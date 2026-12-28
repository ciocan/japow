//! The same examples as in `tests/board.test.ts` of the page.

use japow_live::nickname::{Wrong, nickname};
use unicode_normalization::UnicodeNormalization;

#[test]
fn names_are_short_readable_and_fit_for_children() {
    let good = ["Yuki", "wasd p", "ゆき", "雪の子", "Łukasz", "Zoë-7", "J.R.", "Grape", "Hancock", "Dickens"];
    for name in good {
        assert_eq!(nickname(name), Ok(name.nfkc().collect()));
    }
    assert_eq!(nickname("  a   b  ").as_deref(), Ok("a b"));
    assert_eq!(nickname("Ｙｕｋｉ").as_deref(), Ok("Yuki"));
    let bad = [
        "",
        "a",
        " a ",
        "thirteen char",
        "<b>hi</b>",
        "a\u{202e}b",
        "...",
        "e\u{301}\u{302}\u{303}\u{304}x",
        "fuck",
        "F.u.c.k",
        "sh1t",
        "big d1ck",
    ];
    for name in bad {
        assert!(nickname(name).is_err(), "{name:?}");
    }
}

#[test]
fn romanian_swear_words_are_refused_and_the_good_words_around_them_are_not() {
    let bad =
        "Pula|PULĂ|pulă mea|pula69|pul4|p.u.l.a|sugi pula|sugipula|plm|Muie|mu1e|muieee|muie steaua|pizdă|p1zda|pizdos";
    let more = "futuți|fututi|futu-i|curvă|căcat|coaie|labagiu|târfă|tarfe|poponar|bulangiu|gaozar|sloboz|cur";
    for name in bad.split('|').chain(more.split('|')) {
        assert_eq!(nickname(name), Err(Wrong::Rude), "{name}");
    }
    let good =
        "Popular|Manipulator|Populatie|Scapula|Future|Futurama|Curve|Curcubeu|Muierea|Communist|Curtis|Securea|Cacatua";
    for name in good.split('|') {
        assert_eq!(nickname(name).as_deref(), Ok(name));
    }
}

#[test]
fn spaces_are_the_ones_that_javascript_knows() {
    // JavaScript counts U+FEFF as a space and U+0085 not. Unicode has it the other way round.
    assert_eq!(nickname("a\u{feff}\u{a0}\u{3000}b").as_deref(), Ok("a b"));
    assert_eq!(nickname("a\u{85}b"), Err(Wrong::Letters));
}
