/** Montants en toutes lettres, en français (chèques d'abondance). */

const UNITS = [
    'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze',
    'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** `final` : le nombre n'est pas suivi de « mille » (vingt et cent prennent alors leur s). */
function belowHundred(n: number, final: boolean): string {
    if (n < 20) return UNITS[n];
    if (n < 70) {
        const ten = TENS[Math.floor(n / 10)];
        const unit = n % 10;
        if (unit === 0) return ten;
        return unit === 1 ? `${ten} et un` : `${ten}-${UNITS[unit]}`;
    }
    if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${UNITS[n - 60]}`;
    if (n === 80) return final ? 'quatre-vingts' : 'quatre-vingt';
    return `quatre-vingt-${UNITS[n - 80]}`;
}

function belowThousand(n: number, final: boolean): string {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    if (hundreds === 0) return belowHundred(rest, final);
    const head = hundreds === 1 ? 'cent' : `${UNITS[hundreds]} cent`;
    if (rest === 0) return hundreds > 1 && final ? `${head}s` : head;
    return `${head} ${belowHundred(rest, final)}`;
}

export function numberInWords(value: number): string {
    const n = Math.floor(Math.abs(value));
    if (n === 0) return UNITS[0];
    const parts: string[] = [];
    const billions = Math.floor(n / 1e9);
    const millions = Math.floor((n % 1e9) / 1e6);
    const thousands = Math.floor((n % 1e6) / 1000);
    const rest = n % 1000;
    if (billions > 0) parts.push(`${numberInWords(billions)} milliard${billions > 1 ? 's' : ''}`);
    if (millions > 0) parts.push(`${belowThousand(millions, true)} million${millions > 1 ? 's' : ''}`);
    if (thousands > 0) parts.push(thousands === 1 ? 'mille' : `${belowThousand(thousands, false)} mille`);
    if (rest > 0) parts.push(belowThousand(rest, true));
    return parts.join(' ');
}

const CURRENCIES: Record<string, [string, string]> = {
    FCFA: ['franc CFA', 'francs CFA'],
    EUR: ['euro', 'euros'],
    USD: ['dollar', 'dollars'],
    GBP: ['livre sterling', 'livres sterling'],
    CHF: ['franc suisse', 'francs suisses'],
    CAD: ['dollar canadien', 'dollars canadiens'],
};

export function amountInWords(value: number, currency: string): string {
    const n = Math.floor(Math.abs(value));
    const [one, many] = CURRENCIES[currency] ?? [currency, currency];
    const name = n < 2 ? one : many;
    // « un million de francs », « un million d'euros », mais « un million cinq cents francs »
    const link = n >= 1e6 && n % 1e6 === 0 ? (/^[aeiou]/i.test(name) ? 'd’' : 'de ') : '';
    let words = numberInWords(n);
    if (currency === 'GBP') words = words.replace(/\bun$/, 'une');
    words = `${words} ${link}${name}`;
    return words.charAt(0).toUpperCase() + words.slice(1);
}
