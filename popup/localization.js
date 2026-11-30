// Popup language detection and translation loading.

// Stored preference first, then browser language.
function isPortuguese() {
    const storedLang = localStorage.getItem('popup-language');
    if (storedLang) {
        return storedLang === 'pt-BR';
    }

    const browserLang = navigator.language || navigator.languages?.[0] || '';
    return browserLang.toLowerCase().startsWith('pt');
}

// Cache for loaded translations
let translationsCache = null;
let translationsLocale = null;

// Load translations from JSON file
async function loadTranslations() {
    const locale = isPortuguese() ? 'pt-BR' : 'en-US';
    
    // Return cached translations if already loaded for this locale
    if (translationsCache && translationsLocale === locale) {
        return translationsCache;
    }
    
    try {
        const filename = locale === 'pt-BR' ? 'pt-BR.json' : 'en-US.json';
        const response = await fetch(chrome.runtime.getURL(`assets/locales/${filename}`));
        if (response.ok) {
            translationsCache = await response.json();
            translationsLocale = locale;
            return translationsCache;
        }
    } catch (error) {
        console.warn(`[Localization] Could not load ${locale} translations:`, error);
    }
    return null;
}

// Get translation from JSON by path (e.g., 'popup.searchPlaceholder'), falling back to
// `fallback` (default null) when translations fail to load or the path isn't found.
async function getTranslation(translationPath, fallback = null) {
    const translations = await loadTranslations();
    if (!translations) {
        return fallback;
    }

    const keys = translationPath.split('.');
    let result = translations;

    for (const key of keys) {
        if (result && typeof result === 'object' && key in result) {
            result = result[key];
        } else {
            return fallback;
        }
    }

    return result;
}

// popup.js also calls getTranslation() as a global.
window.LocalizationUtils = { loadTranslations };
