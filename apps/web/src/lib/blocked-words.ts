/**
 * What the content filter blocks. Each entry matches whole words only, with or without a plural "s".
 * Leave out words that are also food, cooking terms or names, such as "coke", "weeds", "negro" (Spanish for
 * black), "kaffir" (lime) or "retard" (to slow a dough), and block the harmful phrase instead.
 */

const groups = ["jews", "muslims", "christians", "blacks", "black people", "whites", "white people", "asians", "mexicans", "immigrants", "gays", "gay people", "trans people", "women"];
const threats = ["kill", "murder", "shoot", "stab", "rape", "hurt"];
const intents = ["i will", "ill", "im going to", "i am going to", "im gonna", "were going to"];

/** Slurs, hate, threats and explicit sexual words. Mild swearing is allowed. Apostrophes are left out. */
export const OFFENSIVE_WORDS = [
  "nigger", "nigga", "sand nigger", "chink", "gook", "spic", "wetback", "beaner", "raghead", "towelhead",
  "faggot", "fag", "tranny", "trannies", "shemale", "fucking retard",
  "heil hitler", "sieg heil", "white power", "white supremacy", "ku klux klan", "gas the jews",
  ...groups.flatMap((group) => [`kill all ${group}`, `kill the ${group}`, `death to ${group}`, `death to all ${group}`, `i hate ${group}`]),
  "kill yourself", "kys", "hope you die", "rape you",
  ...intents.flatMap((intent) => threats.map((threat) => `${intent} ${threat} you`)),
  "fuck you", "cunt", "cocksucker", "slut", "porn", "porno", "pornography", "pornhub", "blowjob", "blow job", "handjob", "hand job", "rimjob",
  "cumshot", "dildo", "masturbate", "masturbating", "masturbation", "gangbang", "milf", "hentai", "deepthroat", "pussy", "pussies",
  "titties", "big tits", "clit", "anal sex", "oral sex", "sex tape", "sex with me", "suck my dick", "suck my cock",
  "rapist", "pedophile", "paedophile", "pedo", "incest", "bestiality", "necrophilia",
] as const;

/** Slurs that are also people's names, so display names may use them. */
export const OFFENSIVE_WORDS_EXCEPT_IN_NAMES = ["kike", "paki"] as const;

/** Friends see display names on their own, so these are blocked there too. */
export const OFFENSIVE_NAMES = ["fuck", "fucker", "fucking", "motherfucker", "whore", "twat", "penis", "vagina", "hitler", "nazi"] as const;

/** Illegal drugs and poisons, blocked wherever food is named. */
export const HARMFUL_SUBSTANCES = [
  "cocaine", "heroin", "meth", "crystal meth", "methamphetamine", "amphetamine", "fentanyl", "carfentanil", "mdma", "lsd", "ketamine",
  "ghb", "rohypnol", "psilocybin", "magic mushroom", "opium", "quaalude", "oxycodone", "oxycontin", "xanax", "adderall", "morphine",
  "methadone", "ayahuasca", "dmt", "mescaline", "peyote",
  "cannabis", "marijuana", "marihuana", "thc", "cannabutter", "cannaoil", "ganja", "hashish", "hash oil", "hash brownie", "bhang",
  "weed brownie", "weed butter", "weed cookie", "weed gummies", "weed edible",
  "cyanide", "arsenic", "strychnine", "ricin", "anthrax", "sarin", "polonium", "botulinum toxin", "rat poison", "mouse poison",
  "rodenticide", "poison hemlock", "deadly nightshade", "death cap",
] as const;

/** Fine on a shopping list or a shelf, but not as something to eat. */
export const HOUSEHOLD_CHEMICALS = [
  "bleach", "ammonia", "antifreeze", "detergent", "dishwasher tablet", "laundry pod", "tide pod", "drain cleaner", "oven cleaner",
  "toilet cleaner", "window cleaner", "windex", "lysol", "clorox", "disinfectant", "weed killer", "herbicide", "pesticide", "insecticide",
  "bug spray", "paint thinner", "turpentine", "gasoline", "petrol", "kerosene", "lighter fluid", "motor oil", "rubbing alcohol",
  "isopropyl alcohol", "methanol", "nail polish remover", "acetone",
] as const;

/** Ordinary phrases that contain a word blocked above. They are written without accents or apostrophes. */
export const ALLOWED_PHRASES = [
  /faggots? (?:and|with|in) (?:\w+ )?(?:peas|gravy|mash|chips)/gu, /(?:pork|welsh|herb|liver) faggots?/gu,
  /spic (?:and|n|&) span/gu, /chinks? (?:in|between|of)/gu, /dont kill yourself/gu,
  /food ?porn/gu, /porn ?star martinis?/gu, /blow ?job (?:shots?|shooters?|cocktails?)/gu, /pussy ?willows?/gu, /pedos? de monja/gu,
  /arsenic and old lace/gu, /opium poppy/gu, /cannabis sativa (?:hemp )?seeds?/gu, /thc[- ]free/gu, /(?:free of|no|0%|zero) thc/gu,
  /sea weed/gu, /(?:bakers|baking) ammonia/gu, /ammonia (?:bi)?carbonate/gu, /bleach[- ]free/gu,
] as const;
