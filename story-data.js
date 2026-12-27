// The fighters' stories, told as noir graphic novels (played by story.js).
// Each fighter has: opening (after the pick in Arcade), door (before Vickey), attendance (before Kedraj, the
// secret boss), ending (after the clear; its last page depends on how the Kedraj fight went) and an artwork.
// Characters are only ever called by their first name. `say` = how the voice should read a line where the
// spelling would mislead it. Pictures: assets/story/<fighter>/<img>.webp (scripts/story/paint_story.mjs).
// Voices: assets/story/<fighter>/<part>_<nn>.m4a, one per line in order (scripts/story/speak_story.mjs):
// run it again after changing a line. A fighter without an entry here simply has no story yet.
(function (root) {
  // where the panels sit on a 1600 x 900 page: x, y, width, height
  const LAYOUTS = {
    A: [[40, 36, 980, 450], [1050, 36, 510, 828], [40, 516, 980, 348]],
    B: [[40, 36, 520, 828], [590, 36, 970, 400], [590, 466, 970, 398]],
    C: [[40, 36, 740, 420], [810, 36, 750, 420], [40, 486, 1520, 378]],
    S: [[200, 150, 1200, 600]]
  };
  const L = (text, at, w, more) => Object.assign({ text, at, w }, more);
  const P = (img, ...lines) => ({ img, lines });
  // where the subject stands (% from the left), for upright phones, which crop the wide pictures (default 50)
  const FOCUS = { op1: 45, op3: 26, op6: 45, op8: 25, door2: 40, door3: 42, att1: 62, end1: 40, end3: 34, end5: 62 };

  const STORIES = {
    sumit: {
      accent: '#ff9a2e',
      letter: 'I know about the samosa. Come home anyway.',
      art: { img: 'unlock', title: 'CAT AND MOUSE', sub: 'SUMIT \u2022 THE MOUSE' },
      opening: {
        part: 'SUMIT \u2022 THE MOUSE', title: 'THE SMALLEST THING IN NEW YORK', bed: 'rain', fx: 'rain',
        pages: [
          { layout: 'A', panels: [
            P('op1', L('New York. It rained all night, and nothing came out clean.', 'br', 42)),
            P('op2', L('Eight million people in this town. Every one of them looked right over my head. I made a career out of that.', 'bl', 90)),
            P('op3', L('Sumit. That is the name on the mailbox. Nobody who really knows me has ever used it.', 'br', 46, { say: 'Soomit. That is the name on the mailbox. Nobody who really knows me, has ever used it.' }))
          ] },
          { layout: 'B', panels: [
            P('op4', L('Class Ten. A samosa goes missing from the canteen. No witnesses. One suspect. He is still chewing.', 'tl', 90, { sfx: 'hit', wait: 0.35, say: 'Class Ten. A sa-mosa goes missing from the canteen. No witnesses. One suspect. He is still chewing.' })),
            P('op5', L('By lunch I had a new name. Mouse. The whole class laughed.', 'tl', 46), L('I laughed too. It seemed quicker.', 'br', 36)),
            P('op6', L('It was a joke for twenty-two years. Then one night, in an alley, it stopped being a joke.', 'br', 44, { sfx: 'thunder', wait: 0.7 }))
          ] },
          { layout: 'C', panels: [
            P('op7', L('The letter had a gold seal and no stamp. I have no address. It found me anyway.', 'bl', 78)),
            P('op8', L('One line. A hand I would know anywhere. Vickey.', 'tr', 46, { say: 'One line. A hand I would know anywhere. Vicky.' }), L('\u201CI know about the samosa. Come home anyway.\u201D', 'br', 60, { kind: 'letter', who: 'vickey', say: 'I know about the sa-mosa. Come home anyway.' })),
            P('op9', L('A smart mouse would have run the other way.', 'tl', 26, { splash: true, sfx: 'sting', wait: 0.5 }), L('I have never once been that smart.', 'br', 25))
          ] }
        ],
        last: 'FIGHT'
      },
      door: {
        part: 'KATHMANDU', title: 'THE LAST DOOR', bed: 'wind', fx: 'embers',
        pages: [
          { layout: 'C', panels: [
            P('door1', L('Nine classmates. Nine gold seals. Every letter in the same hand.', 'tl', 66)),
            P('door2', L('Now it was the biggest cat in Kathmandu, and me. I knew this story. I never liked how it ended.', 'br', 58, { say: 'Now it was the biggest cat in Kat-man-doo, and me. I knew this story. I never liked how it ended.' })),
            P('door3', L('The door was open. Vickey was waiting.', 'tl', 25, { splash: true, sfx: 'sting', wait: 0.5, say: 'The door was open. Vicky was waiting.' }), L('He always did do his homework.', 'br', 24))
          ] }
        ],
        last: 'FACE HIM'
      },
      attendance: {
        part: 'AFTER HOURS', title: 'ROLL CALL', bed: 'wind', fx: 'dust',
        pages: [
          { layout: 'A', panels: [
            P('att1', L('It should have been over. Then the school bell rang.', 'tl', 44, { sfx: 'bell', wait: 1.6 }), L('That school has not had a bell in twenty years.', 'br', 42)),
            P('att2', L('Everybody in Class Ten knew those footsteps. You sat up straight. You stopped breathing.', 'bl', 90)),
            P('att3', L('Kedraj. The principal. He had not aged a day. That was the first bad sign.', 'tl', 36, { say: 'Kade-raj. The principal. He had not aged a day. That was the first bad sign.' }), L('Roll number one. Stand up.', 'br', 32, { kind: 'shout', who: 'kedraj', splash: true, sfx: 'sting', wait: 0.4 }))
          ] }
        ],
        last: 'STAND UP'
      },
      ending: {
        part: 'SUMIT \u2022 THE ENDING', title: 'WITH INTEREST', bed: 'rain', fx: 'embers',
        pages: [
          { layout: 'A', panels: [
            P('end1', L('The cat was on the floor. The mouse was standing. Somebody should tell the children.', 'tr', 36, { sfx: 'hit', wait: 0.35 })),
            P('end2', L('Vickey pushed an old book across the stones. The principal\u2019s register. All our nicknames, in red ink. It had never dried.', 'bl', 90, { say: 'Vicky pushed an old book across the stones. The principal\u2019s register. All our nicknames, in red ink. It had never dried.' })),
            P('end3', L('\u201CI was not looking for a winner,\u201D he said. \u201CI was looking for the one still standing when Kedraj came to collect.\u201D', 'tr', 46, { say: 'I was not looking for a winner, he said. I was looking for the one still standing, when Kade-raj came to collect.' }))
          ] },
          { layout: 'C', panels: [
            P('end4', L('I asked him, why me? He said, because you never stopped running. I told him the truth. I was only ever late.', 'bl', 84)),
            P('end5', L('I went back to the canteen. Same counter. Same smell. I put down one samosa. Twenty-two years, with interest.', 'tl', 66, { say: 'I went back to the canteen. Same counter. Same smell. I put down one sa-mosa. Twenty-two years, with interest.' })),
            P('end6', L('They still call me Mouse. They still laugh.', 'tl', 25), L('This time I laughed because it was funny.', 'br', 26))
          ] },
          { layout: 'S', panels: [
            P('end7', L('', 'bl', 60, { sfx: 'sting', wait: 0.6, by: {
              wet: 'And that night, in an empty school, somebody turned the page.',
              won: 'And in an empty school, the red ink finally dried.',
              lost: 'And in an empty school, the bell was still ringing.'
            } }))
          ] }
        ],
        last: 'CONTINUE'
      }
    }
  };
  root.BR_STORIES = { LAYOUTS, STORIES, FOCUS: { sumit: FOCUS } };
})(typeof window !== 'undefined' ? window : globalThis);
