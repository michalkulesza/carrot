from __future__ import annotations

DEFAULT_LANGUAGE = "en"

EMAIL_STRINGS: dict[str, dict[str, str]] = {
    "verification_subject": {
        "en": "{code} is your Carrot verification code",
        "pl": "{code} to Twój kod weryfikacyjny Carrot",
        "de": "{code} ist dein Carrot-Bestätigungscode",
        "fr": "{code} est votre code de vérification Carrot",
        "es": "{code} es tu código de verificación de Carrot",
        "it": "{code} è il tuo codice di verifica Carrot",
        "pt": "{code} é o seu código de verificação do Carrot",
    },
    "verification_heading": {
        "en": "Verify your email",
        "pl": "Potwierdź swój adres e-mail",
        "de": "Bestätige deine E-Mail-Adresse",
        "fr": "Vérifiez votre adresse e-mail",
        "es": "Verifica tu correo electrónico",
        "it": "Verifica il tuo indirizzo e-mail",
        "pt": "Verifique o seu e-mail",
    },
    "verification_intro": {
        "en": "Enter this code in the Carrot app to activate your account.",
        "pl": "Wpisz ten kod w aplikacji Carrot, aby aktywować konto.",
        "de": "Gib diesen Code in der Carrot-App ein, um dein Konto zu aktivieren.",
        "fr": "Saisissez ce code dans l'application Carrot pour activer votre compte.",
        "es": "Introduce este código en la app de Carrot para activar tu cuenta.",
        "it": "Inserisci questo codice nell'app Carrot per attivare il tuo account.",
        "pt": "Introduza este código na app Carrot para ativar a sua conta.",
    },
    "verification_label": {
        "en": "Your verification code is",
        "pl": "Twój kod weryfikacyjny to",
        "de": "Dein Bestätigungscode lautet",
        "fr": "Votre code de vérification est",
        "es": "Tu código de verificación es",
        "it": "Il tuo codice di verifica è",
        "pt": "O seu código de verificação é",
    },
    "verification_expiry": {
        "en": "It expires in 15 minutes.",
        "pl": "Kod wygasa po 15 minutach.",
        "de": "Er läuft in 15 Minuten ab.",
        "fr": "Il expire dans 15 minutes.",
        "es": "Caduca en 15 minutos.",
        "it": "Scade tra 15 minuti.",
        "pt": "Expira em 15 minutos.",
    },
    "verification_ignore": {
        "en": "If you didn't create a Carrot account, you can safely ignore this email.",
        "pl": "Jeśli nie zakładasz konta w Carrot, zignoruj tę wiadomość.",
        "de": "Wenn du kein Carrot-Konto erstellt hast, kannst du diese E-Mail ignorieren.",
        "fr": "Si vous n'avez pas créé de compte Carrot, vous pouvez ignorer cet e-mail.",
        "es": "Si no has creado una cuenta de Carrot, puedes ignorar este correo.",
        "it": "Se non hai creato un account Carrot, puoi ignorare questa e-mail.",
        "pt": "Se não criou uma conta Carrot, pode ignorar este e-mail.",
    },
    "invitation_subject": {
        "en": "{inviter} invited you to join {household} on Carrot",
        "pl": "{inviter} zaprasza Cię do {household} w Carrot",
        "de": "{inviter} hat dich zu {household} in Carrot eingeladen",
        "fr": "{inviter} vous invite à rejoindre {household} sur Carrot",
        "es": "{inviter} te invitó a unirte a {household} en Carrot",
        "it": "{inviter} ti ha invitato a unirti a {household} su Carrot",
        "pt": "{inviter} convidou-o para {household} no Carrot",
    },
    "invitation_heading": {
        "en": "You're invited!",
        "pl": "Masz zaproszenie!",
        "de": "Du bist eingeladen!",
        "fr": "Vous êtes invité !",
        "es": "¡Estás invitado!",
        "it": "Sei stato invitato!",
        "pt": "Foi convidado!",
    },
    "invitation_body": {
        "en": "{inviter} has invited you to join {household} on Carrot, a shared recipe library.",
        "pl": "{inviter} zaprasza Cię do {household} w Carrot, wspólnej biblioteki przepisów.",
        "de": "{inviter} hat dich eingeladen, {household} in Carrot beizutreten, einer gemeinsamen Rezeptbibliothek.",
        "fr": "{inviter} vous invite à rejoindre {household} sur Carrot, une bibliothèque de recettes partagée.",
        "es": "{inviter} te ha invitado a unirte a {household} en Carrot, una biblioteca de recetas compartida.",
        "it": "{inviter} ti ha invitato a unirti a {household} su Carrot, una libreria di ricette condivisa.",
        "pt": "{inviter} convidou-o para {household} no Carrot, uma biblioteca de receitas partilhada.",
    },
    "invitation_action": {
        "en": "Open the Carrot app to accept or decline the invitation.",
        "pl": "Otwórz aplikację Carrot, aby przyjąć lub odrzucić zaproszenie.",
        "de": "Öffne die Carrot-App, um die Einladung anzunehmen oder abzulehnen.",
        "fr": "Ouvrez l'application Carrot pour accepter ou refuser l'invitation.",
        "es": "Abre la app de Carrot para aceptar o rechazar la invitación.",
        "it": "Apri l'app Carrot per accettare o rifiutare l'invito.",
        "pt": "Abra a app Carrot para aceitar ou recusar o convite.",
    },
    "invitation_footer": {
        "en": "If you don't have the app yet, download it and create a free account. Your invitation will be waiting when you sign up with this email address.",
        "pl": "Jeśli nie masz jeszcze aplikacji, pobierz ją i załóż darmowe konto. Zaproszenie będzie czekać, gdy zarejestrujesz się tym adresem e-mail.",
        "de": "Wenn du die App noch nicht hast, lade sie herunter und erstelle ein kostenloses Konto. Deine Einladung wartet auf dich, sobald du dich mit dieser E-Mail-Adresse registrierst.",
        "fr": "Si vous n'avez pas encore l'application, téléchargez-la et créez un compte gratuit. Votre invitation vous attendra lorsque vous vous inscrirez avec cette adresse e-mail.",
        "es": "Si aún no tienes la app, descárgala y crea una cuenta gratuita. Tu invitación te estará esperando cuando te registres con este correo.",
        "it": "Se non hai ancora l'app, scaricala e crea un account gratuito. Il tuo invito ti aspetterà quando ti registrerai con questo indirizzo e-mail.",
        "pt": "Se ainda não tem a app, descarregue-a e crie uma conta gratuita. O seu convite estará à espera quando se registar com este e-mail.",
    },
}


def localize_email(key: str, language: str, **params: str) -> str:
    variants = EMAIL_STRINGS[key]
    template = variants.get(language) or variants[DEFAULT_LANGUAGE]
    return template.format(**params)
