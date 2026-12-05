/*
 * Translations for every page (desktop, mobile, setup).
 *
 * Usage:
 *   - Static HTML:  <element data-i18n="key">           -> textContent
 *                   <input data-i18n-placeholder="key">  -> placeholder
 *                   <element data-i18n-title="key">      -> title attribute
 *   - JS strings:   t('key')  or  t('key', { n: 92 })   ({n} tokens replaced)
 *   - Any <select data-lang-switch> becomes the language picker (its options
 *     are rebuilt from LANG_NAMES below).
 *
 * Adding a language: add it to LANG_NAMES, then add that language code to the
 * entries below. Missing translations fall back to English automatically.
 *
 * Load with `defer` BEFORE the page's own script so t() is ready in time.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "inv_lang";
  var LANG_NAMES = { en: "English", ro: "Română", ru: "Русский" };
  var LANGS = Object.keys(LANG_NAMES);
  var CONFIG = window.APP_CONFIG || {};
  var DEFAULT_LANG = LANGS.indexOf(CONFIG.default_language) >= 0 ? CONFIG.default_language : "en";

  var T = {
    // ── Navigation / common ────────────────────────────────────────────────
    nav_pending:        { en: "Pending",              ro: "În așteptare",             ru: "Ожидающие" },
    nav_decided:        { en: "Approved & Rejected",  ro: "Aprobate și respinse",     ru: "Одобренные и отклонённые" },
    nav_decided_short:  { en: "Decided",              ro: "Decise",                   ru: "Решённые" },
    nav_templates:      { en: "Templates",            ro: "Șabloane",                 ru: "Шаблоны" },
    nav_admin:          { en: "Admin",                ro: "Administrare",             ru: "Администрирование" },
    nav_more:           { en: "More",                 ro: "Mai mult",                 ru: "Ещё" },
    upload_invoice:     { en: "Upload invoice",       ro: "Încarcă factura",          ru: "Загрузить счёт" },
    settings:           { en: "Settings",             ro: "Setări",                   ru: "Настройки" },
    language:           { en: "Language",             ro: "Limbă",                    ru: "Язык" },
    save:               { en: "Save",                 ro: "Salvează",                 ru: "Сохранить" },
    add:                { en: "Add",                  ro: "Adaugă",                   ru: "Добавить" },
    cancel:             { en: "Cancel",               ro: "Anulează",                 ru: "Отмена" },
    confirm:            { en: "Confirm",              ro: "Confirmă",                 ru: "Подтвердить" },
    approve:            { en: "Approve",              ro: "Aprobă",                   ru: "Одобрить" },
    reject:             { en: "Reject",               ro: "Respinge",                 ru: "Отклонить" },
    delete:             { en: "Delete",               ro: "Șterge",                   ru: "Удалить" },
    remove:             { en: "Remove",               ro: "Elimină",                  ru: "Удалить" },
    log_out:            { en: "Log out",              ro: "Deconectare",              ru: "Выйти" },
    log_in:             { en: "Log in",               ro: "Autentificare",            ru: "Войти" },
    account:            { en: "Account",              ro: "Cont",                     ru: "Аккаунт" },
    logged_in_as:       { en: "Logged in as",         ro: "Autentificat ca",          ru: "Вход выполнен как" },
    permissions:        { en: "Permissions",          ro: "Permisiuni",               ru: "Права доступа" },
    back:               { en: "Back",                 ro: "Înapoi",                   ru: "Назад" },

    // ── Sort bar ───────────────────────────────────────────────────────────
    approved:           { en: "Approved",             ro: "Aprobate",                 ru: "Одобренные" },
    rejected:           { en: "Rejected",             ro: "Respinse",                 ru: "Отклонённые" },
    sort:               { en: "Sort",                 ro: "Sortare",                  ru: "Сортировка" },
    newest_first:       { en: "Newest first",         ro: "Cele mai noi întâi",       ru: "Сначала новые" },
    oldest_first:       { en: "Oldest first",         ro: "Cele mai vechi întâi",     ru: "Сначала старые" },

    // ── Queue / empty states ───────────────────────────────────────────────
    empty_select_invoice: { en: "Select an invoice from the queue to review it.", ro: "Selectează o factură din listă pentru a o examina.", ru: "Выберите счёт из очереди для проверки." },
    no_invoices_here:   { en: "No invoices here.",    ro: "Nicio factură aici.",      ru: "Здесь нет счетов." },
    loading:            { en: "Loading…",             ro: "Se încarcă…",              ru: "Загрузка…" },
    uploading:          { en: "Uploading…",           ro: "Se încarcă…",              ru: "Загрузка…" },
    failed_to_load:     { en: "Failed to load.",      ro: "Încărcare eșuată.",        ru: "Не удалось загрузить." },
    failed_to_load_invoice: { en: "Failed to load invoice.", ro: "Încărcarea facturii a eșuat.", ru: "Не удалось загрузить счёт." },
    unknown_vendor:     { en: "Unknown vendor",       ro: "Furnizor necunoscut",      ru: "Неизвестный поставщик" },
    no_number:          { en: "no #",                 ro: "fără #",                   ru: "без №" },
    time_just_now:      { en: "just now",             ro: "chiar acum",               ru: "только что" },
    time_min_ago:       { en: "{n}m ago",             ro: "acum {n}m",                ru: "{n} мин назад" },
    time_hours_ago:     { en: "{n}h ago",             ro: "acum {n}h",                ru: "{n} ч назад" },
    time_yesterday:     { en: "yesterday",            ro: "ieri",                     ru: "вчера" },
    time_days_ago:      { en: "{n}d ago",             ro: "acum {n}z",                ru: "{n} дн назад" },

    // ── Status badges ──────────────────────────────────────────────────────
    badge_auto_approved:{ en: "Auto-approved",        ro: "Auto-aprobată",            ru: "Автоодобрено" },
    badge_auto_short:   { en: "Auto",                 ro: "Auto",                     ru: "Авто" },
    badge_approved:     { en: "Approved",             ro: "Aprobată",                 ru: "Одобрено" },
    badge_rejected:     { en: "Rejected",             ro: "Respinsă",                 ru: "Отклонено" },
    badge_error:        { en: "Error",                ro: "Eroare",                   ru: "Ошибка" },
    badge_warning:      { en: "Warning",              ro: "Avertisment",              ru: "Предупреждение" },
    badge_clean:        { en: "Clean",                ro: "În regulă",                ru: "Без замечаний" },
    badge_pending:      { en: "Pending",              ro: "În așteptare",             ru: "Ожидает" },
    badge_processing:   { en: "Processing…",          ro: "Se procesează…",           ru: "Обработка…" },
    status_pending_review: { en: "Pending review",    ro: "Așteaptă examinarea",      ru: "Ожидает проверки" },
    processing_hint:    { en: "Reading the invoice — the fields will appear here in a moment.", ro: "Se citește factura — câmpurile vor apărea aici în scurt timp.", ru: "Идёт распознавание счёта — поля появятся здесь через мгновение." },
    uploaded_processing: { en: "Uploaded ✓ — extracting data in the background.", ro: "Încărcat ✓ — se extrag datele în fundal.", ru: "Загружено ✓ — данные извлекаются в фоне." },

    // ── Review panel ───────────────────────────────────────────────────────
    page:               { en: "Page",                 ro: "Pagina",                   ru: "Страница" },
    drag_and_show:      { en: "Drag and show",        ro: "Trage și arată",           ru: "Выделить и показать" },
    teach_hint:         { en: "Click the 🎯 next to a field, then drag a box around the right text.", ro: "Apasă 🎯 de lângă un câmp, apoi trage un chenar în jurul textului corect.", ru: "Нажмите 🎯 рядом с полем, затем выделите рамкой нужный текст." },
    f_vendor:           { en: "Vendor",               ro: "Furnizor",                 ru: "Поставщик" },
    f_invoice_number:   { en: "Invoice number",       ro: "Număr factură",            ru: "Номер счёта" },
    f_invoice_date:     { en: "Invoice date",         ro: "Data facturii",            ru: "Дата счёта" },
    f_currency:         { en: "Currency",             ro: "Monedă",                   ru: "Валюта" },
    f_total_amount:     { en: "Total amount",         ro: "Sumă totală",              ru: "Итоговая сумма" },
    f_vat_amount:       { en: "VAT amount",           ro: "Sumă TVA",                 ru: "Сумма НДС" },
    f_invoice_hash:     { en: "Invoice #",            ro: "Factură nr.",              ru: "Счёт №" },
    f_date:             { en: "Date",                 ro: "Data",                     ru: "Дата" },
    f_total:            { en: "Total",                ro: "Total",                    ru: "Итого" },
    f_vat:              { en: "VAT",                  ro: "TVA",                      ru: "НДС" },
    found:              { en: "Found:",               ro: "Găsit:",                   ru: "Найдено:" },
    pick_from_image:    { en: "Pick from image",      ro: "Alege din imagine",        ru: "Выбрать с изображения" },
    already_prefix:     { en: "This invoice is already", ro: "Această factură este deja", ru: "Этот счёт уже" },
    st_approved:        { en: "approved",             ro: "aprobată",                 ru: "одобрен" },
    st_rejected:        { en: "rejected",             ro: "respinsă",                 ru: "отклонён" },
    st_pending:         { en: "pending",              ro: "în așteptare",             ru: "в ожидании" },
    auto_approved_suffix: { en: "(auto-approved)",    ro: "(auto-aprobată)",          ru: "(автоодобрено)" },
    rejected_prefix:    { en: "Rejected:",            ro: "Respinsă:",                ru: "Отклонено:" },
    auto_approved_at:   { en: "Auto-approved at {n}% confidence threshold.", ro: "Auto-aprobată la pragul de încredere de {n}%.", ru: "Автоодобрено при пороге уверенности {n}%." },

    // ── Reject modal (desktop) ─────────────────────────────────────────────
    reject_invoice:     { en: "Reject invoice",       ro: "Respinge factura",         ru: "Отклонить счёт" },
    reject_invoice_sub: { en: "Pick a reason so the record is clear.", ro: "Alege un motiv ca înregistrarea să fie clară.", ru: "Выберите причину, чтобы запись была понятной." },
    reason_code:        { en: "Reason code",          ro: "Cod motiv",                ru: "Код причины" },
    other_reason:       { en: "Other reason",         ro: "Alt motiv",                ru: "Другая причина" },
    describe_reason:    { en: "Describe the reason…", ro: "Descrie motivul…",         ru: "Опишите причину…" },
    confirm_rejection:  { en: "Confirm rejection",    ro: "Confirmă respingerea",     ru: "Подтвердить отклонение" },
    other_option:       { en: "Other…",               ro: "Altul…",                   ru: "Другое…" },
    all_done:           { en: "All done — no pending invoices left.", ro: "Gata — nu mai sunt facturi în așteptare.", ru: "Готово — ожидающих счетов больше нет." },
    kbd_shortcuts_hint: { en: "Keys: A approve · R reject · J/K next / previous", ro: "Taste: A aprobă · R respinge · J/K următoarea / precedenta", ru: "Клавиши: A — одобрить · R — отклонить · J/K — следующий / предыдущий" },
    rejected_select_another: { en: "Rejected. Select another invoice.", ro: "Respinsă. Selectează altă factură.", ru: "Отклонено. Выберите другой счёт." },
    approved_select_another: { en: "Approved. Select another invoice.", ro: "Aprobată. Selectează altă factură.", ru: "Одобрено. Выберите другой счёт." },
    deleted_select_another:  { en: "Deleted. Select another invoice.",  ro: "Ștearsă. Selectează altă factură.",  ru: "Удалено. Выберите другой счёт." },
    confirm_delete_permanent: { en: "Delete this invoice permanently? This cannot be undone.", ro: "Ștergi definitiv această factură? Acțiunea nu poate fi anulată.", ru: "Удалить этот счёт навсегда? Действие необратимо." },
    confirm_delete_permanent_short: { en: "Delete this invoice permanently?", ro: "Ștergi definitiv această factură?", ru: "Удалить этот счёт навсегда?" },
    confirm_delete_short: { en: "Delete this invoice?", ro: "Ștergi această factură?", ru: "Удалить этот счёт?" },

    // ── Settings (desktop) ─────────────────────────────────────────────────
    auto_approve:       { en: "Auto-approve",         ro: "Auto-aprobare",            ru: "Автоодобрение" },
    enable_auto_approve:{ en: "Enable auto-approve",  ro: "Activează auto-aprobarea", ru: "Включить автоодобрение" },
    auto_approve_warning: { en: "⚠ Only enable this if you're confident in the scan quality and templates. Auto-approved invoices skip human review entirely — when unsure, leave this off.", ro: "⚠ Activează asta doar dacă ești sigur de calitatea scanărilor și a șabloanelor. Facturile auto-aprobate sar complet peste verificarea umană — dacă nu ești sigur, lasă-l dezactivat.", ru: "⚠ Включайте это только если уверены в качестве сканов и шаблонов. Автоодобренные счета полностью пропускают проверку человеком — если не уверены, оставьте выключенным." },
    confidence_threshold: { en: "Confidence threshold (%)", ro: "Prag de încredere (%)", ru: "Порог уверенности (%)" },
    rejection_reason_codes: { en: "Rejection reason codes", ro: "Coduri de motive pentru respingere", ru: "Коды причин отклонения" },
    shared_rejection_codes: { en: "Shared rejection reason codes", ro: "Coduri comune de motive pentru respingere", ru: "Общие коды причин отклонения" },
    shared_rejection_codes_hint: { en: "Visible to everyone who rejects an invoice.", ro: "Vizibile pentru oricine respinge o factură.", ru: "Видны всем, кто отклоняет счета." },
    my_rejection_codes: { en: "My rejection reason codes", ro: "Codurile mele de motive pentru respingere", ru: "Мои коды причин отклонения" },
    my_rejection_codes_hint: { en: "Only visible to you — not shared with anyone else.", ro: "Vizibile doar pentru tine — nu sunt partajate cu nimeni altcineva.", ru: "Видны только вам — не доступны другим." },
    new_code:           { en: "New code…",            ro: "Cod nou…",                 ru: "Новый код…" },
    custom_extraction_fields: { en: "Custom extraction fields", ro: "Câmpuri de extragere personalizate", ru: "Пользовательские поля извлечения" },
    custom_fields_hint: { en: "These fields are passed to the LLM to extract from every invoice. Use a clear description so the model knows what to look for.", ro: "Aceste câmpuri sunt transmise modelului AI pentru a fi extrase din fiecare factură. Folosește o descriere clară pentru ca modelul să știe ce să caute.", ru: "Эти поля передаются ИИ-модели для извлечения из каждого счёта. Дайте чёткое описание, чтобы модель знала, что искать." },
    llm_description_ph: { en: "Description for the LLM…", ro: "Descriere pentru modelul AI…", ru: "Описание для ИИ-модели…" },
    llm_description_ph_short: { en: "LLM description…", ro: "Descriere AI…",           ru: "Описание для ИИ…" },
    threshold_range:    { en: "Threshold must be 0–100", ro: "Pragul trebuie să fie 0–100", ru: "Порог должен быть 0–100" },
    auto_approve_saved: { en: "Auto-approve settings saved.", ro: "Setările de auto-aprobare au fost salvate.", ru: "Настройки автоодобрения сохранены." },
    name_desc_required: { en: "Both field name and description are required.", ro: "Numele câmpului și descrierea sunt obligatorii.", ru: "Требуются и имя поля, и описание." },
    uploader_only_actions: { en: "Uploader-only actions", ro: "Acțiuni permise doar celui care a încărcat", ru: "Действия только для загрузившего" },
    uploader_only_actions_hint: { en: "When enabled, only the person who uploaded an invoice can approve, reject, correct, delete it, or use Drag and show on it. Everyone can still see it in the queue.", ro: "Când este activat, doar persoana care a încărcat o factură o poate aproba, respinge, corecta, șterge sau folosi „Trage și arată” pe ea. Oricine o poate vedea în continuare în listă.", ru: "Если включено, только человек, загрузивший счёт, может одобрить, отклонить, исправить, удалить его или использовать «Выделить и показать». Остальные всё равно видят его в очереди." },
    restrict_to_uploader: { en: "Restrict to uploader", ro: "Restricționează la cel care a încărcat", ru: "Ограничить загрузившим" },
    locked_to_uploader_note: { en: "Locked — only the person who uploaded this invoice can act on it.", ro: "Blocat — doar persoana care a încărcat această factură poate acționa asupra ei.", ru: "Заблокировано — только человек, загрузивший этот счёт, может действовать с ним." },

    // ── Templates ──────────────────────────────────────────────────────────
    no_templates:       { en: "No vendor templates yet.", ro: "Încă nu există șabloane de furnizori.", ru: "Пока нет шаблонов поставщиков." },
    updated:            { en: "Updated",              ro: "Actualizat",               ru: "Обновлено" },
    invalid_json:       { en: "Invalid JSON",         ro: "JSON invalid",             ru: "Неверный JSON" },
    confirm_delete_template: { en: 'Delete template for "{vendor}"?', ro: 'Ștergi șablonul pentru „{vendor}”?', ru: 'Удалить шаблон для «{vendor}»?' },
    tmpl_intro_title:   { en: "Supplier memory",      ro: "Memoria furnizorilor",     ru: "Память по поставщикам" },
    tmpl_intro_body:    { en: "Each supplier gets a card the system builds automatically the first time you scan their invoice. After that, their invoices are read instantly. You usually don't need to change anything here — but if a field is read wrong, type the word printed just before it (for example the word before the date) and save.", ro: "Fiecare furnizor primește un card pe care sistemul îl creează automat prima dată când scanezi factura lui. După aceea, facturile lui sunt citite instant. De obicei nu trebuie să schimbi nimic aici — dar dacă un câmp este citit greșit, scrie cuvântul tipărit chiar înaintea lui (de exemplu cuvântul dinaintea datei) și salvează.", ru: "Для каждого поставщика создаётся карточка — автоматически при первом сканировании его счёта. После этого его счета читаются мгновенно. Обычно здесь ничего менять не нужно, но если поле распознано неверно, впишите слово, напечатанное прямо перед ним (например, слово перед датой), и сохраните." },
    tmpl_recognize_label: { en: "Recognize this supplier when the invoice contains:", ro: "Recunoaște acest furnizor când factura conține:", ru: "Определять поставщика, когда в счёте есть:" },
    tmpl_recognize_hint: { en: "Usually the supplier's name, exactly as printed on their invoices.", ro: "De obicei numele furnizorului, exact cum apare pe facturile lui.", ru: "Обычно название поставщика — точно как напечатано в его счетах." },
    tmpl_keyword_ph:    { en: "word before the value…", ro: "cuvântul dinaintea valorii…", ru: "слово перед значением…" },
    tmpl_status_set:    { en: "reading",              ro: "se citește",               ru: "читается" },
    tmpl_status_unset:  { en: "not set",              ro: "nesetat",                  ru: "не задано" },
    tmpl_saved:         { en: "Saved ✓",              ro: "Salvat ✓",                 ru: "Сохранено ✓" },
    tmpl_advanced:      { en: "Advanced (edit raw)",  ro: "Avansat (editare brută)",  ru: "Расширенно (правка кода)" },
    tmpl_supplier_name: { en: "Supplier name",        ro: "Nume furnizor",            ru: "Название поставщика" },
    tmpl_search_ph:     { en: "Search supplier…",     ro: "Caută furnizor…",          ru: "Поиск поставщика…" },
    tmpl_no_match:      { en: "No supplier matches your search.", ro: "Niciun furnizor nu se potrivește căutării.", ru: "Ни один поставщик не найден." },
    tmpl_admin_only:    { en: "Only admins can edit templates. You can still see everything above.", ro: "Doar administratorii pot edita șabloanele. Poți vedea în continuare tot ce e mai sus.", ru: "Только администраторы могут редактировать шаблоны. Всё, что выше, вам всё равно видно." },
    tmpl_hint_invoice_number: { en: "Word(s) before the number, e.g. \"Invoice No\".", ro: "Cuvântul/cuvintele dinaintea numărului, ex. „Nr. factură”.", ru: "Слово(а) перед номером, напр. «Счёт №»." },
    tmpl_hint_invoice_date: { en: "Word(s) before the date, e.g. \"Invoice Date\".", ro: "Cuvântul/cuvintele dinaintea datei, ex. „Data facturii”.", ru: "Слово(а) перед датой, напр. «Дата счёта»." },
    tmpl_hint_total_amount: { en: "Word(s) before the total, e.g. \"Total Due\".", ro: "Cuvântul/cuvintele dinaintea totalului, ex. „Total de plată”.", ru: "Слово(а) перед итогом, напр. «Итого к оплате»." },
    tmpl_hint_vat_amount: { en: "Word(s) before the tax amount, e.g. \"VAT\".", ro: "Cuvântul/cuvintele dinaintea sumei TVA, ex. „TVA”.", ru: "Слово(а) перед суммой налога, напр. «НДС»." },
    tmpl_hint_currency: { en: "Word(s) before the currency code, e.g. \"Currency\".", ro: "Cuvântul/cuvintele dinaintea monedei, ex. „Monedă”.", ru: "Слово(а) перед кодом валюты, напр. «Валюта»." },

    // ── Admin ──────────────────────────────────────────────────────────────
    no_admin_access:    { en: "You don't have admin access.", ro: "Nu ai acces de administrator.", ru: "У вас нет прав администратора." },
    view_only_note:     { en: "View only — you don't have permission to approve, reject, or delete this invoice.", ro: "Doar vizualizare — nu ai permisiunea de a aproba, respinge sau șterge această factură.", ru: "Только просмотр — у вас нет прав одобрять, отклонять или удалять этот счёт." },
    accounts:           { en: "Accounts",             ro: "Conturi",                  ru: "Аккаунты" },
    th_username:        { en: "Username",             ro: "Utilizator",               ru: "Пользователь" },
    th_admin:           { en: "Admin",                ro: "Admin",                    ru: "Админ" },
    th_view:            { en: "View",                 ro: "Vizualizare",              ru: "Просмотр" },
    th_approve:         { en: "Approve",              ro: "Aprobare",                 ru: "Одобрение" },
    th_correct:         { en: "Correct",              ro: "Corectare",                ru: "Исправление" },
    th_delete:          { en: "Delete",               ro: "Ștergere",                 ru: "Удаление" },
    th_correct_delete:  { en: "Correct & Delete",     ro: "Corectare și ștergere",    ru: "Исправление и удаление" },
    th_approve_delete:  { en: "Approve & Delete",     ro: "Aprobare și ștergere",     ru: "Одобрение и удаление" },
    th_protected:       { en: "Protected",             ro: "Protejat",                 ru: "Защищённый" },
    add_account:        { en: "Add account",          ro: "Adaugă cont",              ru: "Добавить аккаунт" },
    ph_username:        { en: "Username",             ro: "Utilizator",               ru: "Имя пользователя" },
    ph_password:        { en: "Password",             ro: "Parolă",                   ru: "Пароль" },
    create_account:     { en: "Create account",       ro: "Creează cont",             ru: "Создать аккаунт" },
    change_password:    { en: "Change password",      ro: "Schimbă parola",           ru: "Изменить пароль" },
    ph_new_password:    { en: "New password",         ro: "Parolă nouă",              ru: "Новый пароль" },
    telegram_id_label:  { en: "Telegram ID",          ro: "ID Telegram",              ru: "Telegram ID" },
    telegram_id_ph:     { en: "not linked",            ro: "nelegat",                  ru: "не привязан" },
    telegram_id_hint:   { en: "Have them message the bot with /whoami, then paste the number it replies with here.", ro: "Cere-le să scrie /whoami botului, apoi lipește aici numărul primit.", ru: "Попросите отправить боту /whoami и вставьте сюда полученный номер." },
    telegram_id_invalid: { en: "Telegram ID must be a number.", ro: "ID-ul Telegram trebuie să fie un număr.", ru: "Telegram ID должен быть числом." },
    password_changed:   { en: "Password changed ✓",   ro: "Parolă schimbată ✓",       ru: "Пароль изменён ✓" },
    protected_account:  { en: "Protected account",    ro: "Cont protejat",            ru: "Защищённый аккаунт" },
    confirm_delete_account: { en: 'Delete account "{username}"?', ro: 'Ștergi contul „{username}”?', ru: 'Удалить аккаунт «{username}»?' },
    no_permissions:     { en: "No permissions",       ro: "Fără permisiuni",          ru: "Нет прав" },
    delete_account:     { en: "Delete account",       ro: "Șterge contul",            ru: "Удалить аккаунт" },
    show_password:      { en: "Show password",        ro: "Arată parola",             ru: "Показать пароль" },
    hide_password:      { en: "Hide password",        ro: "Ascunde parola",           ru: "Скрыть пароль" },
    admin_locked_notice: { en: "This is another admin's account — only they, or a protected (★) account, can change it.", ro: "Acesta este contul altui administrator — doar el, sau un cont protejat (★), îl poate modifica.", ru: "Это аккаунт другого администратора — изменить его может только он сам или защищённый (★) аккаунт." },

    // ── First-run setup / AI provider ──────────────────────────────────────
    setup_title:        { en: "Welcome — let's set things up", ro: "Bun venit — hai să configurăm", ru: "Добро пожаловать — давайте настроим" },
    setup_intro:        { en: "This takes about a minute. Everything here can be changed later on the Customize page.", ro: "Durează aproximativ un minut. Totul se poate schimba mai târziu în pagina Personalizare.", ru: "Это займёт около минуты. Всё можно изменить позже на странице «Настройка вида»." },
    setup_step_account: { en: "1. Your admin account", ro: "1. Contul tău de administrator", ru: "1. Ваш аккаунт администратора" },
    setup_step_basics:  { en: "2. Basics",            ro: "2. Elemente de bază",      ru: "2. Основное" },
    setup_step_ai:      { en: "3. AI reading (optional)", ro: "3. Citire cu AI (opțional)", ru: "3. Распознавание с ИИ (необязательно)" },
    setup_password_again: { en: "Password again",     ro: "Repetă parola",            ru: "Повторите пароль" },
    setup_password_mismatch: { en: "The two passwords don't match.", ro: "Parolele nu coincid.", ru: "Пароли не совпадают." },
    setup_app_name:     { en: "Name shown in the app", ro: "Numele afișat în aplicație", ru: "Название в приложении" },
    setup_currency:     { en: "Default currency (3 letters, optional)", ro: "Moneda implicită (3 litere, opțional)", ru: "Валюта по умолчанию (3 буквы, необязательно)" },
    setup_ai_hint:      { en: "An AI model reads invoices from suppliers it hasn't seen before. Without one, you type those fields in by hand and teach the app each supplier's layout once.", ro: "Un model AI citește facturile de la furnizori noi. Fără el, completezi câmpurile manual și înveți aplicația aspectul fiecărui furnizor o singură dată.", ru: "Модель ИИ читает счета от новых поставщиков. Без неё поля заполняются вручную, а макет каждого поставщика нужно один раз «показать» приложению." },
    setup_key_from_env: { en: "already set in .env",  ro: "deja setată în .env",      ru: "уже задан в .env" },
    setup_load_samples: { en: "Add 3 sample invoices so I can try it", ro: "Adaugă 3 facturi de probă ca să încerc aplicația", ru: "Добавить 3 примера счетов, чтобы попробовать" },
    setup_load_samples_hint: { en: "They come from a made-up supplier and are read without AI. Delete them whenever you like.", ro: "Sunt de la un furnizor inventat și se citesc fără AI. Le poți șterge oricând.", ru: "Они от вымышленного поставщика и читаются без ИИ. Их можно удалить в любой момент." },
    setup_finish:       { en: "Finish setup",         ro: "Finalizează configurarea", ru: "Завершить настройку" },
    ai_provider:        { en: "Provider",             ro: "Furnizor",                 ru: "Провайдер" },
    ai_base_url:        { en: "Server address",       ro: "Adresa serverului",        ru: "Адрес сервера" },
    ai_api_key:         { en: "API key",              ro: "Cheie API",                ru: "API-ключ" },
    ai_model:           { en: "Model",                ro: "Model",                    ru: "Модель" },
    ai_test:            { en: "Test connection",      ro: "Testează conexiunea",      ru: "Проверить подключение" },
    ai_testing:         { en: "Testing…",             ro: "Se testează…",             ru: "Проверка…" },

    // ── Common additions ───────────────────────────────────────────────────
    nav_customize:      { en: "Customize",            ro: "Personalizare",            ru: "Настройка вида" },
    saving:             { en: "Saving…",              ro: "Se salvează…",             ru: "Сохранение…" },
    saved_ok:           { en: "Saved ✓",              ro: "Salvat ✓",                 ru: "Сохранено ✓" },
    setup_password_hint: { en: "At least 8 characters.", ro: "Cel puțin 8 caractere.", ru: "Не менее 8 символов." },

    // ── CSV export (Approved & Rejected page) ──────────────────────────────
    export_csv:         { en: "Export CSV",           ro: "Exportă CSV",              ru: "Экспорт в CSV" },
    export_which:       { en: "Which invoices",       ro: "Ce facturi",               ru: "Какие счета" },
    export_from:        { en: "From",                 ro: "De la",                    ru: "С" },
    export_to:          { en: "To",                   ro: "Până la",                  ru: "По" },
    export_dates_hint:  { en: "Dates are when the invoice was approved or rejected. Leave both empty to get everything.", ro: "Datele sunt cele în care factura a fost aprobată sau respinsă. Lasă ambele goale ca să primești tot.", ru: "Даты — когда счёт был одобрен или отклонён. Оставьте оба поля пустыми, чтобы выгрузить всё." },
    export_line_items:  { en: "One row per line item", ro: "Câte un rând pentru fiecare poziție", ru: "Отдельная строка для каждой позиции" },
    export_download:    { en: "Download CSV",         ro: "Descarcă CSV",             ru: "Скачать CSV" },
    export_bad_range:   { en: "The \"From\" date is after the \"To\" date.", ro: "Data „De la” este după data „Până la”.", ru: "Дата «С» позже даты «По»." },

    // ── Customize page ─────────────────────────────────────────────────────
    cz_intro:           { en: "Change how the app looks, how it reads invoices, which checks it runs and where it sends results. Changes apply to everyone.", ro: "Schimbă aspectul aplicației, felul în care citește facturile, ce verificări face și unde trimite rezultatele. Modificările se aplică tuturor.", ru: "Здесь меняется вид приложения, то, как оно читает счета, какие проверки делает и куда отправляет результаты. Изменения действуют для всех." },
    cz_load_failed:     { en: "Could not load the settings.", ro: "Setările nu au putut fi încărcate.", ru: "Не удалось загрузить настройки." },
    cz_tab_look:        { en: "Look",                 ro: "Aspect",                   ru: "Внешний вид" },
    cz_tab_ai:          { en: "AI reading",           ro: "Citire cu AI",             ru: "Распознавание ИИ" },
    cz_tab_rules:       { en: "Rules",                ro: "Reguli",                   ru: "Правила" },
    cz_tab_connections: { en: "Connections",          ro: "Conexiuni",                ru: "Интеграции" },

    cz_name_logo:       { en: "Name and logo",        ro: "Nume și logo",             ru: "Название и логотип" },
    cz_app_name:        { en: "App name",             ro: "Numele aplicației",        ru: "Название приложения" },
    cz_app_name_hint:   { en: "Shown in the sidebar, on the login screen and in the browser tab.", ro: "Apare în bara laterală, pe ecranul de autentificare și în fila browserului.", ru: "Показывается в боковом меню, на экране входа и во вкладке браузера." },
    cz_logo:            { en: "Logo",                 ro: "Logo",                     ru: "Логотип" },
    cz_logo_none:       { en: "No logo",              ro: "Fără logo",                ru: "Нет логотипа" },
    cz_logo_upload:     { en: "Upload logo",          ro: "Încarcă logo",             ru: "Загрузить логотип" },
    cz_logo_remove:     { en: "Remove logo",          ro: "Elimină logoul",           ru: "Убрать логотип" },
    cz_logo_hint:       { en: "PNG, JPG, WEBP or GIF, up to 2 MB. A wide, short image works best. It also becomes the browser tab icon.", ro: "PNG, JPG, WEBP sau GIF, până la 2 MB. Cel mai bine arată o imagine lată și joasă. Devine și pictograma din fila browserului.", ru: "PNG, JPG, WEBP или GIF, до 2 МБ. Лучше всего смотрится широкая невысокая картинка. Она же станет значком вкладки браузера." },
    cz_logo_uploaded:   { en: "Logo updated ✓",       ro: "Logo actualizat ✓",        ru: "Логотип обновлён ✓" },
    cz_logo_removed:    { en: "Logo removed.",        ro: "Logoul a fost eliminat.",  ru: "Логотип убран." },
    cz_confirm_remove_logo: { en: "Remove the logo?", ro: "Elimini logoul?",          ru: "Убрать логотип?" },
    cz_colors:          { en: "Colors",               ro: "Culori",                   ru: "Цвета" },
    cz_colors_hint:     { en: "Changes show on this page right away so you can try them. Other people see them after you save.", ro: "Modificările apar imediat pe această pagină, ca să le poți încerca. Ceilalți le văd după ce salvezi.", ru: "Изменения сразу видны на этой странице — можно примерить. Остальные увидят их после сохранения." },
    cz_accent:          { en: "Accent color",         ro: "Culoare de accent",        ru: "Акцентный цвет" },
    cz_accent_hint:     { en: "Highlights: the upload button, the selected invoice, the active menu item.", ro: "Evidențieri: butonul de încărcare, factura selectată, elementul activ din meniu.", ru: "Выделения: кнопка загрузки, выбранный счёт, активный пункт меню." },
    cz_action:          { en: "Button color",         ro: "Culoarea butoanelor",      ru: "Цвет кнопок" },
    cz_action_hint:     { en: "Approve, Save and other main buttons.", ro: "Aprobă, Salvează și alte butoane principale.", ru: "«Одобрить», «Сохранить» и другие главные кнопки." },
    cz_sidebar:         { en: "Sidebar color",        ro: "Culoarea barei laterale",  ru: "Цвет бокового меню" },
    cz_sidebar_hint:    { en: "The menu on the left and the top bar on phones.", ro: "Meniul din stânga și bara de sus pe telefon.", ru: "Меню слева и верхняя полоса на телефоне." },
    cz_low_contrast:    { en: "Text on this color may be hard to read.", ro: "Textul pe această culoare poate fi greu de citit.", ru: "Текст на этом цвете может плохо читаться." },
    cz_preview:         { en: "Preview",              ro: "Previzualizare",           ru: "Как это выглядит" },
    cz_reset_colors:    { en: "Reset to default colors", ro: "Revino la culorile implicite", ru: "Вернуть стандартные цвета" },
    cz_bad_color:       { en: "Colors must look like #302233.", ro: "Culorile trebuie scrise ca #302233.", ru: "Цвет нужно указать в виде #302233." },
    cz_lang_currency:   { en: "Language and currency", ro: "Limbă și monedă",         ru: "Язык и валюта" },
    cz_default_language: { en: "Default language",    ro: "Limba implicită",          ru: "Язык по умолчанию" },
    cz_default_language_hint: { en: "Used until a person picks their own language (each browser remembers its choice).", ro: "Se folosește până când fiecare își alege propria limbă (fiecare browser ține minte alegerea).", ru: "Действует, пока человек не выберет свой язык (браузер запоминает выбор)." },
    cz_default_currency: { en: "Default currency",    ro: "Moneda implicită",         ru: "Валюта по умолчанию" },
    cz_default_currency_hint: { en: "A 3-letter code like EUR or MDL, used when an invoice doesn't say its currency. Leave empty for none.", ro: "Un cod din 3 litere, de ex. EUR sau MDL, folosit când factura nu arată moneda. Lasă gol dacă nu e nevoie.", ru: "Трёхбуквенный код, например EUR или MDL, — если в счёте не указана валюта. Оставьте пустым, если не нужно." },
    cz_bad_currency:    { en: "Currency must be 3 letters, like EUR.", ro: "Moneda trebuie să aibă 3 litere, de ex. EUR.", ru: "Валюта — это 3 буквы, например EUR." },

    cz_ai_card:         { en: "AI model",             ro: "Modelul AI",               ru: "Модель ИИ" },
    cz_ai_intro:        { en: "For suppliers the app hasn't seen before, an AI model reads the invoice. Suppliers it already knows are read from their saved template and are never sent to the AI.", ro: "Facturile de la furnizori noi sunt citite de un model AI. Furnizorii deja cunoscuți sunt citiți după șablonul salvat și nu ajung deloc la AI.", ru: "Счета от новых поставщиков читает модель ИИ. Знакомых поставщиков приложение читает по сохранённому шаблону — их счета в ИИ не отправляются." },
    cz_provider_hint:   { en: "Where the AI runs. \"None\" means invoices from new suppliers arrive with empty fields for you to fill in.", ro: "Unde rulează AI-ul. „None” înseamnă că facturile de la furnizori noi vin cu câmpuri goale, pe care le completezi tu.", ru: "Где работает ИИ. «None» — счета от новых поставщиков приходят с пустыми полями, их заполняете вы." },
    cz_none_provider_note: { en: "AI reading is off. Invoices from new suppliers arrive with empty fields for you to fill in.", ro: "Citirea cu AI este oprită. Facturile de la furnizori noi vin cu câmpuri goale, pe care le completezi tu.", ru: "Распознавание ИИ выключено. Счета от новых поставщиков приходят с пустыми полями — их заполняете вы." },
    cz_base_url_hint:   { en: "The address of the AI server. For Ollama or LM Studio on the same computer, the filled-in address usually works.", ro: "Adresa serverului AI. Pentru Ollama sau LM Studio pe același calculator, adresa completată merge de obicei.", ru: "Адрес сервера ИИ. Для Ollama или LM Studio на этом же компьютере обычно подходит уже подставленный адрес." },
    cz_key_hint:        { en: "The secret key from your provider's website. It is kept on the server and never shown again.", ro: "Cheia secretă de pe site-ul furnizorului. Se păstrează pe server și nu mai este afișată.", ru: "Секретный ключ с сайта провайдера. Хранится на сервере и больше не показывается." },
    cz_key_saved_ph:    { en: "Saved — leave empty to keep it", ro: "Salvat — lasă gol ca să rămână", ru: "Сохранён — оставьте пустым, чтобы не менять" },
    cz_key_env_ph:      { en: "Using the key from the .env file", ro: "Se folosește cheia din fișierul .env", ru: "Используется ключ из файла .env" },
    cz_remove_key:      { en: "Remove saved key",     ro: "Șterge cheia salvată",     ru: "Удалить сохранённый ключ" },
    cz_confirm_remove_key: { en: "Remove the saved API key? AI reading stops until a new key is added (unless the .env file has one).", ro: "Ștergi cheia API salvată? Citirea cu AI se oprește până adaugi o cheie nouă (doar dacă fișierul .env nu are una).", ru: "Удалить сохранённый API-ключ? Распознавание ИИ остановится, пока не будет добавлен новый ключ (если его нет в файле .env)." },
    cz_key_removed:     { en: "Key removed.",         ro: "Cheia a fost ștearsă.",    ru: "Ключ удалён." },
    cz_model_hint:      { en: "The model's exact name, as your provider writes it. Leave empty for the default.", ro: "Numele exact al modelului, așa cum îl scrie furnizorul. Lasă gol pentru cel implicit.", ru: "Точное название модели, как его пишет провайдер. Оставьте пустым — будет модель по умолчанию." },
    cz_vision_model:    { en: "Model for pictures",   ro: "Model pentru imagini",     ru: "Модель для картинок" },
    cz_vision_model_hint: { en: "Used when reading straight from the picture; it must understand images. Leave empty for the default.", ro: "Folosit la citirea direct din imagine; trebuie să înțeleagă imagini. Lasă gol pentru cel implicit.", ru: "Нужна для чтения прямо с картинки и должна понимать изображения. Оставьте пустым — будет по умолчанию." },
    cz_same_as_model:   { en: "same as the model above", ro: "același ca modelul de mai sus", ru: "та же, что выше" },
    cz_vision:          { en: "Read straight from the picture", ro: "Citește direct din imagine", ru: "Читать прямо с картинки" },
    cz_vision_hint:     { en: "Sends the page images to the model. Much more accurate on phone photos. If it fails, the app falls back to reading the text first.", ro: "Trimite imaginile paginilor la model. Mult mai precis pe pozele făcute cu telefonul. Dacă nu reușește, aplicația citește mai întâi textul, ca înainte.", ru: "Отправляет изображения страниц модели. Гораздо точнее на фото с телефона. Если не получится, приложение, как раньше, сначала распознаёт текст." },
    cz_extra:           { en: "Extra instructions",   ro: "Instrucțiuni suplimentare", ru: "Дополнительные указания" },
    cz_extra_hint:      { en: "Optional notes for the AI, in plain words. Example: \"Our invoices show dates as day/month/year.\"", ro: "Note opționale pentru AI, în cuvinte simple. Exemplu: „Pe facturile noastre data este zi/lună/an.”", ru: "Необязательные подсказки для ИИ простыми словами. Например: «В наших счетах дата пишется как день/месяц/год»." },
    cz_ai_test_hint:    { en: "The test uses what is in the form now, even before you save.", ro: "Testul folosește ce este acum în formular, chiar înainte să salvezi.", ru: "Проверка берёт то, что сейчас в форме, даже без сохранения." },
    cz_in_use:          { en: "In use right now",     ro: "Folosit acum",             ru: "Сейчас используется" },
    cz_eff_vision:      { en: "Picture reading",      ro: "Citire din imagine",       ru: "Чтение с картинки" },
    cz_eff_status:      { en: "Status",               ro: "Stare",                    ru: "Состояние" },
    cz_ready:           { en: "Ready",                ro: "Pregătit",                 ru: "Готово" },
    cz_not_ready:       { en: "Not ready — check key, model and address", ro: "Nepregătit — verifică cheia, modelul și adresa", ru: "Не готово — проверьте ключ, модель и адрес" },
    cz_on:              { en: "On",                   ro: "Pornit",                   ru: "Включено" },
    cz_off:             { en: "Off",                  ro: "Oprit",                    ru: "Выключено" },
    cz_from_env:        { en: "from .env or default", ro: "din .env sau implicit",    ru: "из .env или по умолчанию" },
    cz_key_set_here:    { en: "saved here",           ro: "salvată aici",             ru: "сохранён здесь" },
    cz_key_from_env:    { en: "from the .env file",   ro: "din fișierul .env",        ru: "из файла .env" },
    cz_key_missing:     { en: "missing",              ro: "lipsește",                 ru: "не задан" },
    cz_eff_note:        { en: "This is what the app uses after the last save. Anything left empty above comes from the server's .env file or the provider's defaults.", ro: "Asta folosește aplicația după ultima salvare. Ce ai lăsat gol mai sus vine din fișierul .env al serverului sau din valorile implicite ale furnizorului.", ru: "Это то, что приложение использует после последнего сохранения. Всё, что выше оставлено пустым, берётся из файла .env на сервере или из настроек провайдера по умолчанию." },

    cz_rules_fields:    { en: "Required information", ro: "Informații obligatorii",  ru: "Обязательные данные" },
    cz_rules_fields_hint: { en: "\"Must have\": an invoice without it can't be approved. \"Nice to have\": only a warning is shown.", ro: "„Obligatoriu”: o factură fără acest câmp nu poate fi aprobată. „Recomandat”: apare doar un avertisment.", ru: "«Обязательно» — без этого поля счёт нельзя одобрить. «Желательно» — показывается только предупреждение." },
    cz_col_field:       { en: "Field",                ro: "Câmp",                     ru: "Поле" },
    cz_must:            { en: "Must have",            ro: "Obligatoriu",              ru: "Обязательно" },
    cz_nice:            { en: "Nice to have",         ro: "Recomandat",               ru: "Желательно" },
    cz_not_checked:     { en: "Not checked",          ro: "Nu se verifică",           ru: "Не проверять" },
    cz_checks:          { en: "Checks",               ro: "Verificări",               ru: "Проверки" },
    cz_duplicates:      { en: "Duplicate invoices",   ro: "Facturi duplicate",        ru: "Повторные счета" },
    cz_dup_hint:        { en: "Warns when the same invoice seems to have been uploaded twice.", ro: "Avertizează când aceeași factură pare să fi fost încărcată de două ori.", ru: "Предупреждает, если похоже, что один и тот же счёт загрузили дважды." },
    cz_dup_off:         { en: "Don't check",          ro: "Nu verifica",              ru: "Не проверять" },
    cz_dup_number:      { en: "Same invoice number",  ro: "Același număr de factură", ru: "Тот же номер счёта" },
    cz_dup_vendor:      { en: "Same supplier and same invoice number", ro: "Același furnizor și același număr de factură", ru: "Тот же поставщик и тот же номер счёта" },
    cz_line_check:      { en: "Check line items against the total", ro: "Verifică pozițiile față de total", ru: "Сверять позиции счёта с итогом" },
    cz_line_check_hint: { en: "Adds up the invoice lines and compares them with the total minus VAT.", ro: "Adună pozițiile facturii și le compară cu totalul fără TVA.", ru: "Складывает позиции счёта и сравнивает с итогом без НДС." },
    cz_tolerance:       { en: "Allowed difference",   ro: "Diferență permisă",        ru: "Допустимая разница" },
    cz_tolerance_hint:  { en: "Covers rounding. 0.05 means a gap of up to 0.05 in the invoice's currency is fine.", ro: "Acoperă rotunjirile. 0.05 înseamnă că o diferență de până la 0.05 în moneda facturii e acceptată.", ru: "На округление. 0.05 — расхождение до 0.05 в валюте счёта считается нормальным." },
    cz_vat_rates:       { en: "VAT rates (%)",        ro: "Cote TVA (%)",             ru: "Ставки НДС (%)" },
    cz_vat_add_ph:      { en: "e.g. 20",              ro: "ex. 20",                   ru: "напр. 20" },
    cz_vat_hint:        { en: "If set, the VAT on each invoice must match one of these rates. Leave empty to skip this check.", ro: "Dacă sunt setate, TVA-ul fiecărei facturi trebuie să corespundă uneia dintre aceste cote. Lasă gol ca să nu se verifice.", ru: "Если заданы, НДС в каждом счёте должен совпадать с одной из этих ставок. Оставьте пустым, чтобы не проверять." },
    cz_vat_none:        { en: "No rates — the VAT rate isn't checked.", ro: "Nicio cotă — cota TVA nu se verifică.", ru: "Ставок нет — ставка НДС не проверяется." },
    cz_vat_invalid:     { en: "Enter a number between 0 and 100.", ro: "Introdu un număr între 0 și 100.", ru: "Введите число от 0 до 100." },

    cz_webhook:         { en: "Send results to another system (webhook)", ro: "Trimite rezultatele în alt sistem (webhook)", ru: "Отправка результатов в другую систему (вебхук)" },
    cz_webhook_intro:   { en: "When something happens to an invoice, the app sends its data to this address — for example to your accounting system, n8n, Zapier or Make.", ro: "Când se întâmplă ceva cu o factură, aplicația îi trimite datele la această adresă — de exemplu în programul de contabilitate, n8n, Zapier sau Make.", ru: "Когда со счётом что-то происходит, приложение отправляет его данные на этот адрес — например, в бухгалтерскую программу, n8n, Zapier или Make." },
    cz_webhook_url:     { en: "Address (URL)",        ro: "Adresă (URL)",             ru: "Адрес (URL)" },
    cz_webhook_url_hint: { en: "Starts with https://. Leave empty to send nothing.", ro: "Începe cu https://. Lasă gol ca să nu se trimită nimic.", ru: "Начинается с https://. Оставьте пустым — ничего отправляться не будет." },
    cz_bad_url:         { en: "The address must start with http:// or https://.", ro: "Adresa trebuie să înceapă cu http:// sau https://.", ru: "Адрес должен начинаться с http:// или https://." },
    cz_webhook_secret:  { en: "Secret (optional)",    ro: "Secret (opțional)",        ru: "Секрет (необязательно)" },
    cz_secret_hint:     { en: "A password that only you and the receiving system know. It is used to sign each message.", ro: "O parolă pe care o știți doar tu și sistemul care primește. Cu ea se semnează fiecare mesaj.", ru: "Пароль, который знаете только вы и принимающая система. Им подписывается каждое сообщение." },
    cz_remove_secret:   { en: "Remove secret",        ro: "Șterge secretul",          ru: "Удалить секрет" },
    cz_confirm_remove_secret: { en: "Remove the webhook secret? Messages will no longer be signed.", ro: "Ștergi secretul webhook-ului? Mesajele nu vor mai fi semnate.", ru: "Удалить секрет вебхука? Сообщения больше не будут подписываться." },
    cz_secret_removed:  { en: "Secret removed.",      ro: "Secretul a fost șters.",   ru: "Секрет удалён." },
    cz_events:          { en: "Send when",            ro: "Trimite când",             ru: "Отправлять, когда" },
    cz_ev_approved:     { en: "An invoice is approved", ro: "O factură este aprobată", ru: "Счёт одобрен" },
    cz_ev_rejected:     { en: "An invoice is rejected", ro: "O factură este respinsă", ru: "Счёт отклонён" },
    cz_ev_processed:    { en: "An invoice has been read (before review)", ro: "O factură a fost citită (înainte de verificare)", ru: "Счёт распознан (ещё до проверки)" },
    cz_webhook_test:    { en: "Send test message",    ro: "Trimite un mesaj de test", ru: "Отправить тестовое сообщение" },
    cz_webhook_test_hint: { en: "The test uses the saved settings — save first.", ro: "Testul folosește setările salvate — salvează mai întâi.", ru: "Проверка использует сохранённые настройки — сначала сохраните." },
    cz_sending:         { en: "Sending…",             ro: "Se trimite…",              ru: "Отправка…" },
    cz_sig_title:       { en: "How the receiver can check a message is genuine", ro: "Cum verifică destinatarul că un mesaj e autentic", ru: "Как получатель может проверить подлинность сообщения" },
    cz_sig_body1:       { en: "Each message is a POST request with the invoice as JSON and the header X-InvoiceScanner-Event (approved, rejected, processed or test).", ro: "Fiecare mesaj este o cerere POST cu factura în format JSON și antetul X-InvoiceScanner-Event (approved, rejected, processed sau test).", ru: "Каждое сообщение — это POST-запрос со счётом в формате JSON и заголовком X-InvoiceScanner-Event (approved, rejected, processed или test)." },
    cz_sig_body2:       { en: "When a secret is set, it also carries this header:", ro: "Când este setat un secret, are și acest antet:", ru: "Если задан секрет, добавляется ещё и такой заголовок:" },
    cz_sig_body3:       { en: "<hmac> is the HMAC-SHA256 of the raw request body, made with your secret and written in hex. The receiver computes the same value; if both match, the message really came from this app and was not changed on the way.", ro: "<hmac> este HMAC-SHA256 al corpului cererii, exact cum a fost trimis, calculat cu secretul tău și scris în hex. Destinatarul calculează aceeași valoare; dacă se potrivesc, mesajul vine într-adevăr de la această aplicație și nu a fost modificat pe drum.", ru: "<hmac> — это HMAC-SHA256 от тела запроса в исходном виде, посчитанный с вашим секретом, в шестнадцатеричной записи. Получатель считает то же значение; если они совпадают, сообщение точно пришло из этого приложения и не было изменено по пути." },

    // ── Mobile capture ─────────────────────────────────────────────────────
    point_camera:       { en: "Point the camera at the invoice and tap capture.", ro: "Îndreaptă camera spre factură și apasă captură.", ru: "Наведите камеру на счёт и нажмите съёмку." },
    capture_invoice:    { en: "Capture invoice",      ro: "Fotografiază factura",     ru: "Сфотографировать счёт" },
    choose_from_gallery:{ en: "Choose from gallery",  ro: "Alege din galerie",        ru: "Выбрать из галереи" },
    clear:              { en: "Clear",                ro: "Șterge",                   ru: "Очистить" },
    add_page:           { en: "+ Page",               ro: "+ Pagină",                 ru: "+ Страница" },
    upload:             { en: "Upload",               ro: "Încarcă",                  ru: "Загрузить" },
    capture:            { en: "Capture",              ro: "Captură",                  ru: "Съёмка" },
    queue:              { en: "Queue",                ro: "Coadă",                    ru: "Очередь" },

    // ── Mobile login ───────────────────────────────────────────────────────
    logging_in:         { en: "Logging in…",          ro: "Se autentifică…",          ru: "Вход…" },
    wrong_credentials:  { en: "Wrong username or password", ro: "Utilizator sau parolă greșită", ru: "Неверный логин или пароль" },

    // ── Mobile extraction / detail ─────────────────────────────────────────
    extracted_data:     { en: "Extracted data",       ro: "Date extrase",             ru: "Извлечённые данные" },
    scan_another:       { en: "Scan another invoice", ro: "Scanează altă factură",    ru: "Сканировать ещё счёт" },
    invoice_data:       { en: "Invoice data",         ro: "Datele facturii",          ru: "Данные счёта" },
    decision:           { en: "Decision",             ro: "Decizie",                  ru: "Решение" },
    reason:             { en: "Reason",               ro: "Motiv",                    ru: "Причина" },
    reason_for_rejection: { en: "Reason for rejection…", ro: "Motivul respingerii…",  ru: "Причина отклонения…" },
    awaiting_review:    { en: "Awaiting review by an approver", ro: "Așteaptă examinarea de către un aprobator", ru: "Ожидает проверки утверждающим" },
    uploaded_by_label:  { en: "Uploaded by",          ro: "Încărcat de",              ru: "Загрузил" },
    delete_invoice:     { en: "Delete invoice",       ro: "Șterge factura",           ru: "Удалить счёт" },
    extracting_data:    { en: "Extracting data",      ro: "Se extrag datele",         ru: "Извлечение данных" },
    mobile_processing_note: { en: "Reading the invoice in the background. You can scan another now — this one will appear in the Queue when ready.", ro: "Factura se citește în fundal. Poți scana alta acum — aceasta va apărea în Coadă când e gata.", ru: "Счёт распознаётся в фоне. Можно сканировать следующий — этот появится в Очереди, когда будет готов." },
    new_invoice:        { en: "New invoice",          ro: "Factură nouă",             ru: "Новый счёт" },
    reading_invoice:    { en: "Reading the invoice…", ro: "Se citește factura…",      ru: "Распознавание счёта…" }
  };

  function getLang() {
    var l = null;
    try { l = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    return LANGS.indexOf(l) >= 0 ? l : DEFAULT_LANG;
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) < 0) return;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    // Reload so every dynamically-rendered string re-runs through t() in the
    // new language — simplest correct approach for this no-framework app.
    window.location.reload();
  }

  function t(key, vars) {
    var entry = T[key];
    var lang = getLang();
    var str = entry ? (entry[lang] != null ? entry[lang] : entry.en) : key;
    if (vars) {
      str = str.replace(/\{(\w+)\}/g, function (m, name) {
        return vars[name] != null ? vars[name] : m;
      });
    }
    return str;
  }

  function applyStatic(root) {
    root = root || document;
    root.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    root.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    root.querySelectorAll("[data-i18n-title]").forEach(function (el) {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
  }

  function buildLangSwitcher(sel) {
    var current = getLang();
    var options = LANGS.map(function (code) {
      return { value: code, label: LANG_NAMES[code] };
    });
    var currentOpt = options.filter(function (o) { return o.value === current; })[0] || options[0] || { label: current };

    var wrap = document.createElement("div");
    wrap.className = "lang-switcher";
    wrap.innerHTML =
      '<button class="lang-switcher-btn" type="button" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="lang-globe"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z"/></svg></span>' +
        '<span class="lang-current"></span>' +
        '<span class="lang-caret">⌃</span>' +
      '</button>' +
      '<ul class="lang-menu" role="listbox" hidden>' +
        options.map(function (o) {
          return '<li role="option" data-lang="' + o.value + '"' +
                 (o.value === current ? ' class="active"' : '') + '></li>';
        }).join("") +
      '</ul>';
    wrap.querySelector(".lang-current").textContent = currentOpt.label;
    wrap.querySelectorAll(".lang-menu li").forEach(function (li, i) {
      li.textContent = options[i].label;
    });

    sel.style.display = "none";
    sel.parentNode.insertBefore(wrap, sel.nextSibling);

    var btn = wrap.querySelector(".lang-switcher-btn");
    var menu = wrap.querySelector(".lang-menu");
    function close() { menu.hidden = true; wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
    function open() { menu.hidden = false; wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true"); }
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (menu.hidden) open(); else close();
    });
    wrap.querySelectorAll(".lang-menu li").forEach(function (li) {
      li.addEventListener("click", function () { setLang(li.getAttribute("data-lang")); });
    });
    document.addEventListener("click", function (e) { if (!wrap.contains(e.target)) close(); });
  }

  function wireLangSwitchers(root) {
    root = root || document;
    root.querySelectorAll("select[data-lang-switch]").forEach(buildLangSwitcher);
  }

  function init() {
    document.documentElement.lang = getLang();
    applyStatic(document);
    wireLangSwitchers(document);
  }

  // Deferred scripts run after the DOM is parsed, so it's safe to run now; also
  // guard with DOMContentLoaded in case this is ever loaded without `defer`.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.t = t;
  window.i18n = {
    t: t, getLang: getLang, setLang: setLang, applyStatic: applyStatic,
    wireLangSwitchers: wireLangSwitchers, LANGS: LANGS, LANG_NAMES: LANG_NAMES,
  };
})();
