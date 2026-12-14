// Kids Alphabet (Aa-Zz) and Numbers (0-20) datasets for Web Speech API audio quizzes

const KIDS_ALPHABET_PARTS = [
  { label: 'Vowels', indices: [0, 4, 8, 14, 20] },
  { label: 'B–J', indices: [1, 2, 3, 5, 6, 7, 9] },
  { label: 'K–R', indices: [10, 11, 12, 13, 15, 16, 17] },
  { label: 'S–Z', indices: [18, 19, 21, 22, 23, 24, 25] }
];

const KIDS_NUMBERS_PARTS = [
  { label: '0–5', indices: [0, 1, 2, 3, 4, 5] },
  { label: '6–10', indices: [6, 7, 8, 9, 10] },
  { label: '11–15', indices: [11, 12, 13, 14, 15] },
  { label: '16–20', indices: [16, 17, 18, 19, 20] }
];

const KIDS_ALPHABET_BY_LANG = {
  en: [
    ['Aa', 'A'], ['Bb', 'B'], ['Cc', 'C'], ['Dd', 'D'], ['Ee', 'E'],
    ['Ff', 'F'], ['Gg', 'G'], ['Hh', 'H'], ['Ii', 'I'], ['Jj', 'J'],
    ['Kk', 'K'], ['Ll', 'L'], ['Mm', 'M'], ['Nn', 'N'], ['Oo', 'O'],
    ['Pp', 'P'], ['Qq', 'Q'], ['Rr', 'R'], ['Ss', 'S'], ['Tt', 'T'],
    ['Uu', 'U'], ['Vv', 'V'], ['Ww', 'W'], ['Xx', 'X'], ['Yy', 'Y'],
    ['Zz', 'Z']
  ],
  pt: [
    ['Aa', 'á'], ['Bb', 'bê'], ['Cc', 'cê'], ['Dd', 'dê'], ['Ee', 'é'],
    ['Ff', 'éfe'], ['Gg', 'gê'], ['Hh', 'agá'], ['Ii', 'í'], ['Jj', 'jóta'],
    ['Kk', 'ká'], ['Ll', 'éle'], ['Mm', 'ême'], ['Nn', 'êne'], ['Oo', 'ó'],
    ['Pp', 'pê'], ['Qq', 'quê'], ['Rr', 'érre'], ['Ss', 'ésse'], ['Tt', 'tê'],
    ['Uu', 'ú'], ['Vv', 'vê'], ['Ww', 'dáblio'], ['Xx', 'xis'], ['Yy', 'ípsilon'],
    ['Zz', 'zê']
  ],
  es: [
    ['Aa', 'a'], ['Bb', 'be'], ['Cc', 'ce'], ['Dd', 'de'], ['Ee', 'e'],
    ['Ff', 'efe'], ['Gg', 'ge'], ['Hh', 'hache'], ['Ii', 'i'], ['Jj', 'jota'],
    ['Kk', 'ka'], ['Ll', 'ele'], ['Mm', 'eme'], ['Nn', 'ene'], ['Oo', 'o'],
    ['Pp', 'pe'], ['Qq', 'cu'], ['Rr', 'erre'], ['Ss', 'ese'], ['Tt', 'te'],
    ['Uu', 'u'], ['Vv', 'uve'], ['Ww', 'uve doble'], ['Xx', 'equis'], ['Yy', 'ye'],
    ['Zz', 'zeta']
  ],
  fr: [
    ['Aa', 'a'], ['Bb', 'bé'], ['Cc', 'cé'], ['Dd', 'dé'], ['Ee', 'euh'],
    ['Ff', 'effe'], ['Gg', 'gé'], ['Hh', 'ache'], ['Ii', 'i'], ['Jj', 'ji'],
    ['Kk', 'ka'], ['Ll', 'elle'], ['Mm', 'emme'], ['Nn', 'enne'], ['Oo', 'o'],
    ['Pp', 'pé'], ['Qq', 'cu'], ['Rr', 'erre'], ['Ss', 'esse'], ['Tt', 'té'],
    ['Uu', 'u'], ['Vv', 'vé'], ['Ww', 'double vé'], ['Xx', 'ixe'], ['Yy', 'i grec'],
    ['Zz', 'zède']
  ],
  de: [
    ['Aa', 'A'], ['Bb', 'Be'], ['Cc', 'Zeh'], ['Dd', 'De'], ['Ee', 'E'],
    ['Ff', 'Eff'], ['Gg', 'Ge'], ['Hh', 'Ha'], ['Ii', 'I'], ['Jj', 'Jott'],
    ['Kk', 'Ka'], ['Ll', 'Ell'], ['Mm', 'Emm'], ['Nn', 'Enn'], ['Oo', 'O'],
    ['Pp', 'Pe'], ['Qq', 'Kuh'], ['Rr', 'Err'], ['Ss', 'Ess'], ['Tt', 'Te'],
    ['Uu', 'U'], ['Vv', 'Fau'], ['Ww', 'We'], ['Xx', 'Ix'], ['Yy', 'Ypsilon'],
    ['Zz', 'Zett']
  ]
};

const KIDS_NUMBERS_BY_LANG = {
  en: [
    ['0', 'zero'], ['1', 'one'], ['2', 'two'], ['3', 'three'], ['4', 'four'],
    ['5', 'five'], ['6', 'six'], ['7', 'seven'], ['8', 'eight'], ['9', 'nine'],
    ['10', 'ten'], ['11', 'eleven'], ['12', 'twelve'], ['13', 'thirteen'], ['14', 'fourteen'],
    ['15', 'fifteen'], ['16', 'sixteen'], ['17', 'seventeen'], ['18', 'eighteen'], ['19', 'nineteen'],
    ['20', 'twenty']
  ],
  pt: [
    ['0', 'zero'], ['1', 'um'], ['2', 'dois'], ['3', 'três'], ['4', 'quatro'],
    ['5', 'cinco'], ['6', 'seis'], ['7', 'sete'], ['8', 'oito'], ['9', 'nove'],
    ['10', 'dez'], ['11', 'onze'], ['12', 'doze'], ['13', 'treze'], ['14', 'quatorze'],
    ['15', 'quinze'], ['16', 'dezesseis'], ['17', 'dezessete'], ['18', 'dezoito'], ['19', 'dezenove'],
    ['20', 'vinte']
  ],
  es: [
    ['0', 'cero'], ['1', 'uno'], ['2', 'dos'], ['3', 'tres'], ['4', 'cuatro'],
    ['5', 'cinco'], ['6', 'seis'], ['7', 'siete'], ['8', 'ocho'], ['9', 'nueve'],
    ['10', 'diez'], ['11', 'once'], ['12', 'doce'], ['13', 'trece'], ['14', 'catorce'],
    ['15', 'quince'], ['16', 'dieciséis'], ['17', 'diecisiete'], ['18', 'dieciocho'], ['19', 'diecinueve'],
    ['20', 'veinte']
  ],
  fr: [
    ['0', 'zéro'], ['1', 'un'], ['2', 'deux'], ['3', 'trois'], ['4', 'quatre'],
    ['5', 'cinq'], ['6', 'six'], ['7', 'sept'], ['8', 'huit'], ['9', 'neuf'],
    ['10', 'dix'], ['11', 'onze'], ['12', 'douze'], ['13', 'treize'], ['14', 'quatorze'],
    ['15', 'quinze'], ['16', 'seize'], ['17', 'dix-sept'], ['18', 'dix-huit'], ['19', 'dix-neuf'],
    ['20', 'vingt']
  ],
  de: [
    ['0', 'null'], ['1', 'eins'], ['2', 'zwei'], ['3', 'drei'], ['4', 'vier'],
    ['5', 'fünf'], ['6', 'sechs'], ['7', 'sieben'], ['8', 'acht'], ['9', 'neun'],
    ['10', 'zehn'], ['11', 'elf'], ['12', 'zwölf'], ['13', 'dreizehn'], ['14', 'vierzehn'],
    ['15', 'fünfzehn'], ['16', 'sechzehn'], ['17', 'siebzehn'], ['18', 'achtzehn'], ['19', 'neunzehn'],
    ['20', 'zwanzig']
  ]
};
