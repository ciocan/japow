//! What a name may be. It is a port of `src/engine/nickname.ts` and has to give the same answers.

use regex::Regex;
use std::sync::LazyLock;
use unicode_normalization::UnicodeNormalization;

const MIN: usize = 2;
const MAX: usize = 12;

/// Refused anywhere in a name, in English and Romanian.
const NEVER: [&str; 25] = [
    "fuck", "shit", "cunt", "nigg", "fagg", "bitch", "whore", "slut", "penis", "vagina", "hitler", "nazi", "porn",
    "jizz", "wank", "twat", "retard", "pizd", "coaie", "labagi", "poponar", "bulangi", "gaoz", "gaoaz", "sugipul",
];
/// Refused unless an r follows: "muiere" is a woman, and "future" is fine.
const NOT_BEFORE_R: [&str; 2] = ["muie", "futu"];
/// Refused as a word of its own, because good words have them inside.
const ALONE: &str = "ass arse cock dick tits cum fag rape rapist kkk anal anus sex nig coon spic kike \
    pula pule pulii pulica pulamea plm fut fute futai curva curvo cur curu cacat tarfa tarfe sloboz jidan";

/// What is wrong with a name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Wrong {
    Short,
    Long,
    Letters,
    Rude,
}

fn is_space(c: char) -> bool {
    // JavaScript's \s, which is not quite Unicode's.
    c == '\u{feff}' || (c.is_whitespace() && c != '\u{85}')
}

fn unmask(c: char) -> char {
    match c {
        '0' => 'o',
        '1' | '!' => 'i',
        '3' => 'e',
        '4' => 'a',
        '5' => 's',
        '7' => 't',
        '8' => 'b',
        _ => c,
    }
}

fn rude(name: &str) -> bool {
    static MARKS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{M}").expect("it is a fixed pattern"));
    static BETWEEN: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^\p{L}]+").expect("it is a fixed pattern"));
    let split: String = name.nfd().collect();
    let plain = MARKS.replace_all(&split, "").to_lowercase();
    // A digit can stand for a letter, or only follow a word.
    [plain.chars().map(unmask).collect(), plain].iter().any(|text: &String| {
        let words: Vec<&str> = BETWEEN.split(text).collect();
        let joined = words.concat();
        let alone = |word: &str| ALONE.split(' ').any(|bad| bad == word);
        NEVER.iter().any(|bad| joined.contains(bad))
            || NOT_BEFORE_R
                .iter()
                .any(|bad| joined.match_indices(bad).any(|(at, _)| !joined[at + bad.len()..].starts_with('r')))
            || words.iter().any(|word| alone(word))
            || alone(&joined)
    })
}

/// The name as it will be shown, or what is wrong with it.
pub fn nickname(typed: &str) -> Result<String, Wrong> {
    static LETTERS: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^[\p{L}\p{M}\p{N} ._!-]+$").expect("it is a fixed pattern"));
    static READABLE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[\p{L}\p{N}]").expect("it is a fixed pattern"));
    static STACKED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{M}{3}").expect("it is a fixed pattern"));
    let whole: String = typed.nfkc().collect();
    let name = whole.split(is_space).filter(|word| !word.is_empty()).collect::<Vec<_>>().join(" ");
    let length = name.chars().count();
    if length < MIN {
        Err(Wrong::Short)
    } else if length > MAX {
        Err(Wrong::Long)
    } else if !LETTERS.is_match(&name) || !READABLE.is_match(&name) || STACKED.is_match(&name) {
        Err(Wrong::Letters)
    } else if rude(&name) {
        Err(Wrong::Rude)
    } else {
        Ok(name)
    }
}
