export const DE_ACCOUNT: Record<string, string> = {
  // Menu and login
  'Grimoire Icon': 'Grimoire-Symbol',
  'background image': 'Hintergrundbild',
  'Please wait...': 'Bitte warten...',
  'Welcome back {name}': 'Willkommen zurück, {name}',
  'Please verify your email address using the link in your inbox.':
    'Bitte bestätige deine E-Mail-Adresse über den Link in deinem Posteingang.',
  'Resend verification email': 'Bestätigungs-E-Mail erneut senden',
  'I have verified': 'Ich habe bestätigt',
  'Create': 'Erstellen',
  'Repertoire': 'Repertoire',
  'Play against Stockfish': 'Gegen Stockfish spielen',
  'Home': 'Startseite',
  'Board': 'Brett',
  'Your area': 'Dein Bereich',
  'Your repertoire trainer': 'Dein Repertoire-Trainer',
  'Every opening starts with a plan.': 'Jede Eröffnung beginnt mit einem Plan.',
  'Collect your variations and practise them move by move.':
    'Sammle deine Varianten und trainiere sie Zug für Zug.',
  'Open repertoire': 'Repertoire öffnen',
  'Learn openings. Play with confidence.': 'Eröffnungen lernen. Sicherer spielen.',
  'Settings': 'Einstellungen',
  'Log Out': 'Abmelden',
  'Log In': 'Anmelden',
  'Sign Up': 'Registrieren',
  'Back': 'Zurück',
  'Cancel': 'Abbrechen',
  'Delete account': 'Konto löschen',
  'Permanently delete your account, profile, and all saved folders and games. This cannot be undone. Enter your current password to confirm.':
    'Lösche dein Konto, dein Profil und alle gespeicherten Ordner und Partien dauerhaft. Das kann nicht rückgängig gemacht werden. Gib zur Bestätigung dein aktuelles Passwort ein.',
  'Current password': 'Aktuelles Passwort',
  'Permanently delete my account': 'Mein Konto dauerhaft löschen',
  'Hide password': 'Passwort verbergen',
  'Show password': 'Passwort anzeigen',

  // Login form
  'Username': 'Benutzername',
  '4–42 letters A–Z, numbers, underscores, or single spaces between words.':
    '4–42 Buchstaben A–Z, Ziffern, Unterstriche oder einzelne Leerzeichen zwischen Wörtern.',
  'eMail': 'E-Mail',
  'Password': 'Passwort',
  'Confirm Password': 'Passwort bestätigen',
  'I agree to the Terms of Use.': 'Ich stimme den Nutzungsbedingungen zu.',
  'Please read the {terms} before creating your account.':
    'Bitte lies die {terms}, bevor du dein Konto erstellst.',
  'guest': 'Gast',
  'About': 'Über',
  'Grimoire is a browser-based chess app for analysis, play and opening practice. You can play against Stockfish at several strength levels or analyze positions, save games as PGN to your own repertoire, replay them, and drill them in randomized training rounds. The interface is available in German and English. Built with Angular, TypeScript, chess.js and Stockfish.js, using Firebase for accounts and storage. The engine runs entirely in the browser, and a guest mode works without an account.':
    'Grimoire ist eine browserbasierte Schach-Anwendung zum Analysieren, Spielen und Üben von Eröffnungen. Man spielt gegen Stockfish in mehreren Stärkestufen oder lässt Stellungen analysieren, speichert Partien als PGN in einem eigenen Repertoire, spielt sie nach und trainiert sie in Ordnern als zufällige Übungsrunden. Die Oberfläche gibt es auf Deutsch und Englisch. Gebaut mit Angular, TypeScript, chess.js und Stockfish.js, mit Firebase für Konten und Datenspeicherung. Die Engine läuft komplett lokal im Browser, und ein Gastmodus funktioniert ohne Konto.',
  'Already have an account?': 'Du hast bereits ein Konto?',
  "Don't have an account?": 'Du hast noch kein Konto?',
  'Your username could not be loaded. Please try signing in again.':
    'Dein Benutzername konnte nicht geladen werden. Bitte melde dich erneut an.',

  // Legal footer
  'Legal information': 'Rechtliche Hinweise',
  'Legal notice': 'Impressum',
  'Privacy policy': 'Datenschutzerklärung',
  'Terms of Use': 'Nutzungsbedingungen',

  // Validation messages
  'Please enter a name.': 'Bitte gib einen Namen ein.',
  'Please enter no more than 42 characters.': 'Bitte gib höchstens 42 Zeichen ein.',
  'Please enter at least 4 characters.': 'Bitte gib mindestens 4 Zeichen ein.',
  'Use letters A-Z, numbers, underscores, and single spaces between words.':
    'Verwende Buchstaben A–Z, Ziffern, Unterstriche und einzelne Leerzeichen zwischen Wörtern.',
  'Please enter your email address.': 'Bitte gib deine E-Mail-Adresse ein.',
  'Please enter a valid email address.': 'Bitte gib eine gültige E-Mail-Adresse ein.',
  'Please enter your password.': 'Bitte gib dein Passwort ein.',
  'Please enter at least 8 characters.': 'Bitte gib mindestens 8 Zeichen ein.',
  'Please confirm your password.': 'Bitte bestätige dein Passwort.',
  'The passwords do not match.': 'Die Passwörter stimmen nicht überein.',
  'You must accept the Terms of Use to create an account.':
    'Du musst die Nutzungsbedingungen akzeptieren, um ein Konto zu erstellen.',

  // Status and error messages
  'Verification email sent. Please check your inbox and spam folder.':
    'Bestätigungs-E-Mail gesendet. Bitte prüfe deinen Posteingang und deinen Spam-Ordner.',
  'Your email is not verified yet. Open the link in your email, then check again.':
    'Deine E-Mail-Adresse ist noch nicht bestätigt. Öffne den Link in deiner E-Mail und prüfe dann erneut.',
  'Too many requests. Please wait before requesting another verification email.':
    'Zu viele Anfragen. Bitte warte, bevor du eine weitere Bestätigungs-E-Mail anforderst.',
  'The verification email could not be sent. Please try again later.':
    'Die Bestätigungs-E-Mail konnte nicht gesendet werden. Bitte versuche es später erneut.',
  'Verification could not be checked. Please try again or sign in again.':
    'Die Bestätigung konnte nicht geprüft werden. Bitte versuche es erneut oder melde dich neu an.',
  'Please verify your email address before using this feature.':
    'Bitte bestätige deine E-Mail-Adresse, bevor du diese Funktion nutzt.',
  'The password is incorrect. Your account was not deleted.':
    'Das Passwort ist falsch. Dein Konto wurde nicht gelöscht.',
  'Account deletion could not be completed. Please retry or contact support.':
    'Das Konto konnte nicht vollständig gelöscht werden. Bitte versuche es erneut oder kontaktiere den Support.',
  'The email or password is incorrect.': 'Die E-Mail-Adresse oder das Passwort ist falsch.',
  'An account with this email already exists.': 'Es existiert bereits ein Konto mit dieser E-Mail-Adresse.',
  'Please choose a stronger password with at least 8 characters.':
    'Bitte wähle ein stärkeres Passwort mit mindestens 8 Zeichen.',
  'The password does not meet the password requirements. Please use at least 8 characters.':
    'Das Passwort erfüllt die Anforderungen nicht. Bitte verwende mindestens 8 Zeichen.',
  'Too many attempts. Please try again later.': 'Zu viele Versuche. Bitte versuche es später erneut.',
  'Connection failed. Please check your internet connection.':
    'Verbindung fehlgeschlagen. Bitte prüfe deine Internetverbindung.',
  'Email/password sign-in is not enabled in Firebase.':
    'Die Anmeldung mit E-Mail und Passwort ist in Firebase nicht aktiviert.',
  'The profile could not be saved. Check the Firebase database rules and try registering again.':
    'Das Profil konnte nicht gespeichert werden. Prüfe die Firebase-Datenbankregeln und versuche die Registrierung erneut.',
  'Authentication failed. Please try again.': 'Die Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.',

  // Auth service errors
  'This name is already in use.': 'Dieser Name wird bereits verwendet.',
  'Names must contain 4 to 42 letters, numbers, underscores, and single spaces between words.':
    'Namen müssen 4 bis 42 Buchstaben, Ziffern, Unterstriche und einzelne Leerzeichen zwischen Wörtern enthalten.',
  'Registration failed and the new account could not be fully removed. Please sign in to delete it or contact support.':
    'Die Registrierung ist fehlgeschlagen und das neue Konto konnte nicht vollständig entfernt werden. Melde dich an, um es zu löschen, oder kontaktiere den Support.',
  'Your account was created, but the verification email could not be sent. Please try sending it again.':
    'Dein Konto wurde erstellt, aber die Bestätigungs-E-Mail konnte nicht gesendet werden. Bitte sende sie erneut.',
  'Please sign in to request a verification email.':
    'Bitte melde dich an, um eine Bestätigungs-E-Mail anzufordern.',
  'Your email address is already verified.': 'Deine E-Mail-Adresse ist bereits bestätigt.',
  'Please sign in to check your email verification.':
    'Bitte melde dich an, um deine E-Mail-Bestätigung zu prüfen.',
  'Your session changed. Please sign in again.': 'Deine Sitzung hat sich geändert. Bitte melde dich erneut an.',
  'Please sign in and enter your current password to delete your account.':
    'Bitte melde dich an und gib dein aktuelles Passwort ein, um dein Konto zu löschen.',
  'The username must be migrated before this account can be deleted. Please contact support.':
    'Der Benutzername muss zuerst migriert werden, bevor dieses Konto gelöscht werden kann. Bitte kontaktiere den Support.',
  'Your profile and saved games were deleted, but your sign-in account could not be deleted. Please retry account deletion or contact support.':
    'Dein Profil und deine gespeicherten Partien wurden gelöscht, aber dein Anmeldekonto konnte nicht gelöscht werden. Bitte versuche es erneut oder kontaktiere den Support.',
};
