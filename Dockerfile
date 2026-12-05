# Invoice Scanner - one image with the API and both web frontends.
#   docker build -t invoice-scanner .
# Extra OCR languages (Debian tesseract-ocr-<code> package codes):
#   docker build --build-arg TESSERACT_LANGS="deu fra" -t invoice-scanner .
FROM python:3.12-slim

LABEL org.opencontainers.image.source="https://github.com/mark-tetelea/invoice-scanner" \
      org.opencontainers.image.title="Invoice Scanner" \
      org.opencontainers.image.description="Self-hosted invoice capture, OCR, AI extraction and approval." \n      org.opencontainers.image.licenses="MIT"

ARG TESSERACT_LANGS="deu fra spa ita por nld pol ron rus ukr"
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr \
       $(for lang in $TESSERACT_LANGS; do printf 'tesseract-ocr-%s ' "$lang"; done) \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app
COPY frontend ./frontend

ENV PYTHONUNBUFFERED=1 \
    FRONTEND_DIR=/app/frontend \
    UPLOAD_DIR=/data/uploads

VOLUME /data
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
