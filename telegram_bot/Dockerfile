FROM python:3.12-slim

LABEL org.opencontainers.image.source="https://github.com/mark-tetelea/invoice-scanner" \
      org.opencontainers.image.title="Invoice Scanner Telegram bot" \
      org.opencontainers.image.description="Telegram bot that sends invoice photos to Invoice Scanner." \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY bot.py .

CMD ["python", "bot.py"]
