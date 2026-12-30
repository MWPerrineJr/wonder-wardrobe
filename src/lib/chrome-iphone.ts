/**
 * Marks Chrome on an iPhone for the style rule in styles.css (spec R34). Held sideways, that browser
 * hides the top of our pages behind its address bar, and scrolling can't bring it back.
 * For the page head: it runs before the first paint, so the page never jumps.
 */
export const CHROME_IPHONE_SCRIPT = `if (/iPhone.*CriOS/.test(navigator.userAgent)) document.documentElement.dataset.chromeIphone = "";`;
