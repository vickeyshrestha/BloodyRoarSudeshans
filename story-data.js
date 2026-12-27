// The fighters' stories, told as noir graphic novels (played by story.js).
// Each fighter has: opening (after the pick in Arcade), door (before Vickey), attendance (before Kedraj, the
// secret boss), ending (after the clear; its last page depends on how the Kedraj fight went) and an artwork.
// Characters are only ever called by their first name. `say` = how the voice should read a line where the
// spelling would mislead it. Pictures: assets/story/<fighter>/<img>.webp, or the ones every story
// uses, assets/story/shared (scripts/story/paint_story.mjs).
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
            P('shared/op8', L('One line. A hand I would know anywhere. Vickey.', 'tr', 46, { say: 'One line. A hand I would know anywhere. Vicky.' }), L('\u201CI know about the samosa. Come home anyway.\u201D', 'br', 60, { kind: 'letter', who: 'vickey', say: 'I know about the sa-mosa. Come home anyway.' })),
            P('op9', L('A smart mouse would have run the other way.', 'tl', 26, { splash: true, sfx: 'sting', wait: 0.5 }), L('I have never once been that smart.', 'br', 25))
          ] }
        ],
        last: 'FIGHT'
      },
      door: {
        part: 'KATHMANDU', title: 'THE LAST DOOR', bed: 'wind', fx: 'embers',
        pages: [
          { layout: 'C', panels: [
            P('shared/door1', L('Nine classmates. Nine gold seals. Every letter in the same hand.', 'tl', 66)),
            P('door2', L('Now it was the biggest cat in Kathmandu, and me. I knew this story. I never liked how it ended.', 'br', 58, { say: 'Now it was the biggest cat in Kat-man-doo, and me. I knew this story. I never liked how it ended.' })),
            P('shared/door3', L('The door was open. Vickey was waiting.', 'tl', 25, { splash: true, sfx: 'sting', wait: 0.5, say: 'The door was open. Vicky was waiting.' }), L('He always did do his homework.', 'br', 24))
          ] }
        ],
        last: 'FACE HIM'
      },
      attendance: {
        part: 'AFTER HOURS', title: 'ROLL CALL', bed: 'wind', fx: 'dust',
        pages: [
          { layout: 'A', panels: [
            P('shared/att1', L('It should have been over. Then the school bell rang.', 'tl', 44, { sfx: 'bell', wait: 1.6 }), L('That school has not had a bell in twenty years.', 'br', 42)),
            P('shared/att2', L('Everybody in Class Ten knew those footsteps. You sat up straight. You stopped breathing.', 'bl', 90)),
            P('shared/att3', L('Kedraj. The principal. He had not aged a day. That was the first bad sign.', 'tl', 36, { say: 'Kade-raj. The principal. He had not aged a day. That was the first bad sign.' }), L('Roll number one. Stand up.', 'br', 32, { kind: 'shout', who: 'kedraj', splash: true, sfx: 'sting', wait: 0.4 }))
          ] }
        ],
        last: 'STAND UP'
      },
      ending: {
        part: 'SUMIT \u2022 THE ENDING', title: 'WITH INTEREST', bed: 'rain', fx: 'embers',
        pages: [
          { layout: 'A', panels: [
            P('end1', L('The cat was on the floor. The mouse was standing. Somebody should tell the children.', 'tr', 36, { sfx: 'hit', wait: 0.35 })),
            P('shared/end2', L('Vickey pushed an old book across the stones. The principal\u2019s register. All our nicknames, in red ink. It had never dried.', 'bl', 90, { say: 'Vicky pushed an old book across the stones. The principal\u2019s register. All our nicknames, in red ink. It had never dried.' })),
            P('shared/end3', L('\u201CI was not looking for a winner,\u201D he said. \u201CI was looking for the one still standing when Kedraj came to collect.\u201D', 'tr', 46, { say: 'I was not looking for a winner, he said. I was looking for the one still standing, when Kade-raj came to collect.' }))
          ] },
          { layout: 'C', panels: [
            P('end4', L('I asked him, why me? He said, because you never stopped running. I told him the truth. I was only ever late.', 'bl', 84)),
            P('end5', L('I went back to the canteen. Same counter. Same smell. I put down one samosa. Twenty-two years, with interest.', 'tl', 66, { say: 'I went back to the canteen. Same counter. Same smell. I put down one sa-mosa. Twenty-two years, with interest.' })),
            P('end6', L('They still call me Mouse. They still laugh.', 'tl', 25), L('This time I laughed because it was funny.', 'br', 26))
          ] },
          { layout: 'S', panels: [
            P('shared/end7', L('', 'bl', 60, { sfx: 'sting', wait: 0.6, by: {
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

  // Every other story has the same nine + three + three + seven pictures; only the words are given here:
  // op  = [op1, op2, op3, op4, op5 twice, op6, op7, op8, op9 twice], letter = Vickey's line on op8
  // door = [door1, door2, door3 twice], att = [att1 twice, att2, att3], end = [end1 ... end5, end6 twice]
  // (null = the words most stories share)
  const DOOR1 = 'Nine classmates. Nine gold seals. Every letter in the same hand.';
  const DOOR3 = 'The door was open. Vickey was waiting.';
  const ATT = ['It should have been over. Then the school bell rang.', 'That school has not had a bell in twenty years.', 'Everybody in Class Ten knew those footsteps. You sat up straight. You stopped breathing.'];
  const REGISTER = 'Vickey pushed an old book across the stones. The principal\u2019s register. All our nicknames, in red ink. It had never dried.';
  const WHY = '\u201CI was not looking for a winner,\u201D he said. \u201CI was looking for the one still standing when Kedraj came to collect.\u201D';
  const LAST = { wet: 'And that night, in an empty school, somebody turned the page.', won: 'And in an empty school, the red ink finally dried.', lost: 'And in an empty school, the bell was still ringing.' };
  const SH = 'shared/';
  function tell(o) {
    const [a, b, c, d, e, f, g, h, i, j, k] = o.op, D = o.door, T = o.att, E = o.end, fx = o.fx || {};
    const FIRST = o.who.split(' ')[0];
    return {
      accent: o.accent, letter: o.letter, art: { img: 'unlock', title: o.art, sub: o.who },
      opening: {
        part: o.who, title: o.title, bed: o.bed || 'wind', fx: o.air || 'dust',
        pages: [
          { layout: 'A', panels: [P('op1', L(a, 'br', 44)), P('op2', L(b, 'bl', 90)), P('op3', L(c, 'br', 46))] },
          { layout: 'B', panels: [P('op4', L(d, 'tl', 90, { sfx: 'hit', wait: 0.35 })), P('op5', L(e, 'tl', 50), L(f, 'br', 40)), P('op6', L(g, 'br', 46, { sfx: fx.op6 || 'thunder', wait: 0.7 }))] },
          { layout: 'C', panels: [P('op7', L(h, 'bl', 82)), P(SH + 'op8', L(i, 'tr', 52), L('\u201C' + o.letter + '\u201D', 'br', 62, { kind: 'letter', who: o.letterBy || 'vickey' })), P('op9', L(j, 'tl', 26, { splash: true, sfx: 'sting', wait: 0.5 }), L(k, 'br', 25))] }
        ],
        last: 'FIGHT'
      },
      door: {
        part: 'KATHMANDU', title: 'THE LAST DOOR', bed: 'wind', fx: 'embers',
        pages: [{ layout: 'C', panels: [P(SH + 'door1', L(D[0] || DOOR1, 'tl', 66)), P('door2', L(D[1], 'br', 60)), P(SH + 'door3', L(D[2] || DOOR3, 'tl', 25, { splash: true, sfx: 'sting', wait: 0.5 }), L(D[3], 'br', 25))] }],
        last: 'FACE HIM'
      },
      attendance: {
        part: 'AFTER HOURS', title: 'ROLL CALL', bed: 'wind', fx: 'dust',
        pages: [{ layout: 'A', panels: [P(SH + 'att1', L(T[0] || ATT[0], 'tl', 44, { sfx: 'bell', wait: 1.6 }), L(T[1] || ATT[1], 'br', 42)), P(SH + 'att2', L(T[2] || ATT[2], 'bl', 90)), P(SH + 'att3', L(T[3], 'tl', 38), L(o.shout || 'Roll number one. Stand up.', 'br', 32, { kind: 'shout', who: 'kedraj', splash: true, sfx: 'sting', wait: 0.4 }))] }],
        last: o.shout ? 'PRESENT' : 'STAND UP'
      },
      ending: {
        part: FIRST + ' \u2022 THE ENDING', title: o.endTitle, bed: o.bed || 'wind', fx: 'embers',
        pages: [
          { layout: 'A', panels: [P('end1', L(E[0], 'tr', 40, { sfx: 'hit', wait: 0.35 })), P(SH + 'end2', L(E[1] || REGISTER, 'bl', 90)), P(SH + 'end3', L(E[2] || WHY, 'tr', 48))] },
          { layout: 'C', panels: [P('end4', L(E[3], 'bl', 86)), P('end5', L(E[4], 'tl', 72)), P('end6', L(E[5], 'tl', 26, { splash: true, sfx: 'sting', wait: 0.5 }), L(E[6], 'br', 26))] },
          { layout: 'S', panels: [P(SH + 'end7', L('', 'bl', 60, { sfx: 'sting', wait: 0.6, by: o.by || LAST }))] }
        ],
        last: 'CONTINUE'
      }
    };
  }

  STORIES.munna = tell({
    who: 'MUNNA \u2022 THE TIGER', accent: '#ff7a2a', title: 'EXTRA TIME', endTitle: 'FULL TIME', art: 'KING OF THE TOUCHLINE', bed: 'rain', air: 'rain',
    letter: 'Come home, Tiger. This one goes to extra time.',
    op: ['London. The final whistle had gone an hour ago. I was still running. Some men never hear it.', 'Munna. Nine on the shirt. Thirty-eight in the knees.', 'They love you for ninety minutes. After that, you are a wet man standing in a field.', 'Class Ten. A throw-in. It was not even our throw. I disagreed with the referee, out loud.', 'The whole field went quiet. He gave me the ball. He gave me his whistle, too. Tiger, they said.', 'He asked if I wanted his shoes.', 'It was a nickname for twenty-two years. Then one night, my shadow came out with stripes.', 'The letter was on the penalty spot. No stamp. No footprints in the mud.', 'I knew that handwriting. Vickey. He always did pass late.', 'All my life, I had been holding back one roar.', 'That night, I let it go.'],
    door: [null, 'My legs were gone. That is when you find out what the rest of you is made of.', null, 'I did not knock. I never learned how.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. I had aged enough for both of us.'],
    end: ['Full time. The tiger was standing. The tiger wanted very much to sit down.', null, null, 'He said the tiger was always the strongest. I told him the truth. The tiger is mostly tired.', 'I went back to our old school ground. The goalposts were two bricks. They had always been two bricks.', 'Some kids were one player short. We lost, nine to two.', 'Best match of my life.']
  });
  STORIES.nirbhaya = tell({
    who: 'NIRBHAYA \u2022 THE ANT', accent: '#6fa8ff', title: 'THE WEIGHT', endTitle: 'FOURTH FLOOR', art: 'FIFTY TIMES HIS WEIGHT',
    letter: 'You carried the bench. Now help me carry this.',
    op: ['Schwerin. A castle, a lake, and more swans than any man can trust.', 'My name is Nirbhaya. It means fearless. My class took one look at that, and called me Ant.', 'I move things for a living. Pianos. Safes. Other people\u2019s problems. I have never dropped one.', 'Class Ten. One school bench. Four floors of stairs. Everybody was suddenly looking at somebody else.', 'So I carried it up. Alone. By the top floor, I was the Ant.', 'Nobody helped. They did hold the door.', 'An ant can lift fifty times its weight. One night by the lake, the rest of me finally agreed.', 'The ants brought the letter. A hundred of them, in a perfect line. They did not look surprised to see me.', 'Vickey. Only he would write to an ant, and send it by ant.', 'I looked around for somebody to hold my bag.', 'Then I remembered who I was.'],
    door: [null, 'Nine friends on the floor. I wanted to pick up every one of them. I had one door left to open.', null, 'It looked heavy. I was almost happy.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. He had never carried anything, either.'],
    end: ['He fell like a wardrobe. I know exactly how a wardrobe falls.', null, null, 'He asked me how I was still standing. I told him. Practice.', 'I went back for the bench. Fourth floor. Right where I left it. Somebody had carved two words in it. Thank you.', 'Then I picked up my friends, one by one, and took them home.', 'Nobody helped. They did hold the door.']
  });
  STORIES.dinesh = tell({
    who: 'DINESH \u2022 THE MOLE', accent: '#d8a25a', title: 'UNDERGROUND', endTitle: 'DAYLIGHT', art: 'WHAT THE GROUND REMEMBERS', fx: { op6: 'crack' },
    letter: 'You always find what is buried. Something is buried under our school.',
    op: ['The hills of Nepal. Forty feet down, nobody asks you how you are. I liked it there.', 'Dinesh. I dig wells. People pay me to look for the bottom. I have never told them there isn\u2019t one.', 'I do not see much. I hear everything. The ground talks all night, if you let it.', 'Class Ten. I dropped my glasses. The whole class helped me search the floor. With their shoes.', 'I found them with my eyes shut. By smell. So, I was Mole.', 'They were under the teacher. I did not say how I knew.', 'The shovel broke on a Tuesday. By Wednesday I had dug nine more feet. I do not own another shovel.', 'The letter was in the clay. Forty feet down. Somebody knew exactly where I would be.', 'Vickey. He had written it very large. That was kind.', 'People think the dark is empty.', 'It was only waiting for me to take off my glasses.'],
    door: [null, 'I could not see him well. That was fine. I could feel every step he took.', null, 'I found the wall first. Then I found the door.'],
    att: [null, null, null, 'Kedraj. The principal. I could not see his face. I could smell the red ink.'],
    end: ['The panther was down. I was fairly sure it was the panther.', null, null, 'He took me to our old classroom. I put my hand on the floor. Something under there had a pulse.', 'I filled that hole myself. Stone. Clay. And one page, torn from a red book.', 'Then I put my glasses back on. The sun was coming up.', 'I had forgotten it did that.']
  });
  STORIES.vickey = tell({
    who: 'VICKEY \u2022 THE BLACK PANTHER', accent: '#9a6bff', title: 'THE MAN WHO WROTE THE LETTERS', endTitle: 'FIFTEEN GUESTS', art: 'THE MASTERMIND', bed: 'rain', air: 'rain',
    letter: 'If they beat you, good. That was the point.',
    op: ['Kathmandu. Half the city had no power. The other half was pretending not to notice.', 'My name is Vickey. I am the villain in fifteen other stories. This one is mine.', 'I live quietly. A desk. A lamp. A red book that does not belong to me.', 'Class Ten. The principal gave us all new names. He wrote them in his register, in red ink.', 'Tiger. Mole. Mouse. I was the quiet one at the back. He looked at me, and he wrote, Cat.', 'Everybody laughed. Cats grow.', 'I found that register under the old classroom. Twenty-two years in the ground. The ink was still wet.', 'So I wrote fifteen letters. I did not say why. If I had, they would have come as friends.', 'I did not need friends. I needed the strongest thing any of us had ever been.', 'Fifteen beasts were coming to my door.', 'I put the kettle on.'],
    door: ['I had beaten nine of my friends. I know every one of their birthdays.', 'One left. He stood in the dark, wearing my coat. He had my face.', 'The door was open. I had left it open.', 'He always did do his homework. So did I.'],
    att: [null, null, null, 'Kedraj. The principal. This was who the letters were really for.'],
    end: ['I beat the last thing I was afraid of. It had my handwriting.', 'I went back to the book. All our nicknames, in red ink. I had been reading it alone, every night, for a year. That was my mistake.', 'I always said, somebody has to stay awake. It sounds noble. Mostly it is just lonely.', 'They were all waiting outside. Fifteen of them. Bruised, limping, and furious. Not one had gone home.', 'I had a speech ready. Adheesh said, you are paying for the momos.', 'It was the best thing anybody ever said to me.', 'I paid. It was a lot of momos.']
  });
  STORIES.adheesh = tell({
    who: 'ADHEESH \u2022 THE ELEPHANT', accent: '#e0b060', title: 'I REMEMBER EVERYTHING', endTitle: 'PAID IN FULL', art: 'THE LONG MEMORY',
    letter: 'You remember everything. So tell me who wrote our names.',
    op: ['Chitwan. I drove south until the road ran out. Elephants do that, when something is coming.', 'Adheesh. They say an elephant never forgets. They say it like it is a gift.', 'I lift heavy things in a dark room. It helps. None of them weigh as much as what I remember.', 'Class Ten. I kept a notebook. Who owed what. Five rupees. A pen. One apology that never came.', 'By exam week, the whole school owed me money. So they called me Elephant.', 'It was cheaper than paying.', 'One morning, the mirror got too small for me. I had not moved.', 'The letter was waiting at the gym. Gold seal. I knew the handwriting before I broke it.', 'Vickey. I knew the ink, too. I had lent him the pen.', 'I closed my eyes, and I remembered.', 'So did the elephant.'],
    door: [null, 'I remembered his face at fifteen. I hoped he would forgive me for what I was about to do to it.', null, 'He still owed me a pen.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. Believe me. I would have remembered.'],
    end: ['The ground shook twice. Once when he fell. Once when I sat down.', null, null, 'He held out a hand. I remembered everything he had ever done. I took it anyway.', 'I tore up the notebook. Every debt. They never tell you that about memory. You are allowed to put it down.', 'I did keep one page.', 'He still has my pen.']
  });
  STORIES.krishna = tell({
    who: 'KRISHNA \u2022 THE ROOSTER', accent: '#ff6a2a', title: 'FIRST LIGHT', endTitle: 'FOUR O\u2019CLOCK', art: 'THE HOUR BEFORE DAWN',
    letter: 'You always woke us up. Do it one more time.',
    op: ['Kathmandu. Four in the morning. The whole city was asleep. I was already wearing a tie.', 'Krishna. A respectable man. Good suit. Firm handshake. Feathers in the drain.', 'Somebody has to be first. First on the road. First at the desk. First to know that something is wrong.', 'Class Ten. The hostel had one alarm clock. It was me. Four o\u2019clock. Every day. For a year.', 'They called me Rooster. They called me other things, too.', 'I was awake for all of them.', 'I thought I had grown out of it. Then one dawn I cleared my throat, and every light in the street came on.', 'The letter was on my desk. I am always the first one in. Somebody had been in before me.', 'Vickey. He had waited twenty-two years to wake me up.', 'It would be light in an hour. I straightened my tie.', 'I had something to announce.'],
    door: [null, 'The night always looks strongest just before it loses. I have watched it lose every day of my life.', null, 'I was four minutes early.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. I do not think he sees many mornings.'],
    end: ['He asked me if it was over. I pointed behind him. It was getting light.', null, null, 'I said, you could have just called. He said, you would have woken everybody up. That was fair.', 'I walked home through the old market in a ruined suit. The shutters were going up. An old man wished me good morning.', 'At four o\u2019clock I climbed onto the roof, and woke up everybody.', 'Nobody complained. Almost nobody.']
  });
  STORIES.sunil = tell({
    who: 'SUNIL \u2022 BILLAA, THE WEIRD CAT', accent: '#a070ff', title: 'NOBODY SAW HIM COME IN', endTitle: 'MARKED PRESENT', art: 'NINE LIVES, ONE HAT', bed: 'rain', air: 'rain', fx: { op6: 'sting' },
    letter: 'One weird cat to another. The door will be locked. Come in anyway.',
    op: ['London. The fog comes in on little feet. So do I.', 'Sunil. You will not remember me. Do not feel bad. It is a professional standard.', 'Some nights, men follow me into alleys. I always feel sorry about it. They have families.', 'Class Ten. An empty chair. You look away. You look back. It is not empty.', 'Nobody ever saw me walk in. I was just there. Billaa, they said. The weird cat.', 'I was marked absent for a year. I came every day.', 'Then one night, I walked past a lamp, and my shadow stopped. It had seen something it liked.', 'I took off my hat. The letter was inside. I had been wearing it all day. That is good work.', 'Vickey. There were always two cats in that class.', 'I opened my coat.', 'Somebody else came out.'],
    door: [null, 'He never heard me come in. Nobody does. I coughed. It seemed polite.', null, 'I had been inside for an hour.'],
    att: [null, null, null, 'Kedraj. The principal. He looked straight at me. Nobody had ever done that before.'],
    end: ['Two cats walked into a room. I am the one telling the story.', null, null, 'He asked me how I got past the locks. I said, what locks?', 'They kept a chair for me at the reunion. It was empty all night. So was the plate, by the end.', 'Somebody asked, did Sunil ever come?', 'I did. It was a lovely evening.']
  });
  STORIES.beemal = tell({
    who: 'BEEMAL \u2022 THE SAADHU', accent: '#ffb02e', title: 'THE SOUND OF NOTHING', endTitle: 'WIDE AWAKE', art: 'THE MONK WHO WOKE UP', fx: { op6: 'sting' },
    letter: 'Time to wake up, Saadhu.',
    op: ['Kyoto. Rain on old wood. I had come a long way to sit still.', 'Beemal. A quiet man, with loud hair.', 'I sweep the steps. I light the lamps. I do not think about school. I am very good at not thinking.', 'Class Ten. I sat with my eyes closed, perfectly still, for a whole year. The teachers were very moved.', 'They thought I was meditating. Saadhu, they said. The holy man.', 'I was asleep.', 'I liked the lie. I ran from it for twenty years. Then one evening, the candles lit themselves.', 'The letter lay on the altar. The smoke was leaning toward it. Smoke knows things.', 'Vickey. He sat behind me. He used to wake me before the bell.', 'I breathed in. I breathed out.', 'I was very awake.'],
    door: [null, 'I bowed to him. Peace is a wonderful thing. Sometimes you have to go through somebody to get to it.', null, 'I wiped my feet.'],
    att: [null, null, null, 'Kedraj. The principal. The only man I ever stayed awake for.'],
    end: ['He was angry. Then he was tired. Then he was only my friend, lying on the floor.', null, null, 'We sat down. We said nothing for an hour. It was the best talk we ever had.', 'At the old school, they had kept my desk. There was a clean spot in the dust. It was the shape of my face.', 'I closed my eyes. They thought I was meditating.', 'Let them.']
  });
  STORIES.suwas = tell({
    who: 'SUWAS \u2022 THE MONKEY', accent: '#ffc23a', title: 'DOWN FROM THE TREE', endTitle: 'THE VIEW FROM THE TOP', art: 'EIGHT LIMBS AND A TAIL',
    letter: 'Come down from the tree. The exam is starting.',
    op: ['Dubai. White sand. Cold drink. Nobody trying to kill me. I gave it a week.', 'Suwas. I am good at only two things. The other one is resting.', 'The holiday was a cover story. Every night, I kicked a palm tree until it apologised.', 'Class Ten. Final exam. I had not studied. There was a guava tree. One thing led to another.', 'They passed the paper up to me. I passed. Monkey, they said.', 'Eighty-one percent. With a view.', 'Then one morning, there were footprints on my ceiling. They were my size.', 'The waiter brought me a letter I had not ordered. Then there was no waiter. There were no peanuts, either.', 'Vickey. He was the one who passed the paper up.', 'I finished my drink. I paid. I am not an animal.', 'Well.'],
    door: [null, 'Fists. Elbows. Knees. Shins. I had run out of jokes. I still had eight limbs left.', null, 'I used the window. Old habit.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. He still wanted that exam paper back.'],
    end: ['He asked me what I would do, now that I had won. I asked him if there was food.', null, null, 'He said, you could have been anything. I said, I was in a tree, and I was happy. He thought about that.', 'I went to see the guava tree. They had built a wall around it. That is funny. A wall.', 'From the top, you can see the whole school. We were so small.', 'We thought it was the whole world.']
  });
  STORIES.sunmaya = tell({
    who: 'SUNMAYA \u2022 THE BEE', accent: '#ffcf3a', title: 'THE HUM', endTitle: 'EVERY LIGHT IN THE VALLEY', art: 'QUEEN OF THE VALLEY', fx: { op6: 'sting' },
    letter: 'You kept the city while we were gone. Now it needs its sting.',
    op: ['Kathmandu. Everybody else flew away. Somebody had to mind the hive.', 'Sunmaya. I know every roof in this valley, and who is late home under it.', 'They think the city sleeps. It does not sleep. It hums. You have to know what to listen for.', 'Class Ten. I hummed when I studied. One note. Six hours. It was not popular.', 'They called me Bee. They laughed. Then the results came.', 'First in class. The laughing stopped.', 'Then one evening I hummed on the roof, and the whole valley hummed back.', 'The letter came through a closed window. My bees had already read it. They were not happy.', 'Vickey. He lives four streets away. He could have knocked.', 'People forget. Bees are very gentle.', 'Right up until you touch the house.'],
    door: [null, 'A bee stings once, and dies. I had done it nine times since breakfast.', null, 'I did not wait to be asked in. It is my city.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. The whole hive went silent.'],
    end: ['The cat was on the floor. I told him to stay there. He stayed there.', null, null, 'He said he was only trying to protect us. I said, you could have asked. He looked at his shoes. Good.', 'They had all come home. For one night, every light in the valley had somebody I knew under it.', 'I stood on the roof, and I hummed. This time, they all joined in.', 'Terribly.']
  });
  STORIES.ibu = tell({
    who: 'IBU \u2022 THE HIPPO', accent: '#ff5a44', title: 'THIN ICE', endTitle: 'SORRY ABOUT THE DOOR', art: 'SORRY IN ADVANCE', fx: { op6: 'crack' },
    letter: 'The ice is thin here too, brother. Bring your weight.',
    op: ['Canada. Minus thirty. The kind of cold that asks to see your papers.', 'Ibu. Left defence. A gentle man, with eleven hundred penalty minutes.', 'Hockey is a polite game. You wear armour. You carry a stick. You say sorry.', 'Class Ten. A long lesson, after a big lunch. I yawned. It was a good one.', 'The pages turned. The windows shook. Somebody said they could see Tuesday in there. Hippo.', 'The teacher lost his place. He never found it.', 'Then one night on the lake, I leaned on the ice. The ice leaned back. Then it gave up.', 'The letter was under the ice. Two feet down. I said sorry to the lake. Then I got it out.', 'Vickey. He always stood behind me in the school photo. For the wind.', 'People see a hippo, and they think, slow.', 'It is a nice last thought.'],
    door: [null, 'I took off my gloves. In hockey, that means the talking is over.', null, 'I used the wall. Sorry about the wall.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. For once in my life, I did not yawn.'],
    end: ['He went down like a door. I helped him up. I said sorry. I meant it, mostly.', null, null, 'He asked if it had hurt. I said, which part? He said, the twenty-two years. I said, yes. That part.', 'I taught them all hockey that week. On a rooftop. With brooms. Eleven injuries. A new record.', 'Then somebody said something boring, and I yawned.', 'Every light in the street went out.']
  });
  STORIES.sarin = tell({
    who: 'SARIN \u2022 THE GUNSLINGER', accent: '#ffd23a', title: 'THE SECOND ROOSTER', endTitle: 'TWO ROOSTERS', art: 'HIGH NOON, KATHMANDU TIME', fx: { op6: 'crack' },
    letter: 'Two roosters. One dawn. Settle it here.',
    op: ['Las Vegas. Nobody comes here to be found. The house always wins.', 'Sarin. I drink slowly. I tip well. I sit where I can see the door.', 'The news said there were monsters. The man next to me laughed. I ordered another one.', 'Class Ten. The class already had a Rooster. Krishna. He got there first. He always gets there first.', 'I crowed anyway. So they said, fine. You are the one with the guns.', 'They were finger guns. They were only ever finger guns.', 'Then one night, I pointed at my glass. I said, bang. The glass agreed.', 'The barman slid me a letter. I said, who from? He said, you first. There was nobody behind the bar.', 'Vickey. He never could leave an argument unfinished.', 'I left a good tip.', 'I had a feeling I was not coming back for the change.'],
    door: [null, 'Ten steps, then turn, then fire. That is how the old films do it. I only ever needed three.', null, 'I kicked it anyway. For the look of it.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. Neither had my aim.'],
    end: ['He reached for the shadows. I was quicker. I blew the smoke off my finger. Old habit.', null, null, 'He asked me where I learned to shoot like that. I told him. The back row.', 'I found Krishna on a rooftop, at four in the morning. Two roosters. He looked at me. I looked at him.', 'We crowed together.', 'The neighbours still talk about it. So does their lawyer.']
  });
  STORIES.anita = tell({
    who: 'ANITA \u2022 THE KANGAROO', accent: '#ff8a3a', title: 'THE LONG JUMP', endTitle: 'NOT ONE DROP', art: 'SIX THOUSAND MILES, ONE JUMP', fx: { op6: 'sting' },
    letter: 'The gate is locked again. You know what to do.',
    op: ['The outback. Nothing for three hundred miles, and all of it wants to bite you.', 'Anita. I take people into the desert. Bringing them back costs extra.', 'My tracks were behind me in the sand. They were ten metres apart. I had not been running.', 'Class Ten. The gate was locked. I was late. I was also holding a cup of tea.', 'I jumped it. I did not spill one drop. Kangaroo, they said.', 'That was years before I bought the ticket to Australia. I try not to think about that.', 'At night, something in me kept looking at the horizon, and thinking, that is not far.', 'The letter was standing in the sand. Gold seal. No tracks around it. Not even mine.', 'Vickey. He saw me go over that gate. He was late, too.', 'Home was six thousand miles away.', 'I took a run-up.'],
    door: [null, 'I had crossed an ocean to kick him in the head. It seemed rude to stop now.', null, 'I was almost disappointed. I like a locked one.'],
    att: [null, null, null, 'Kedraj. The principal. He had not aged a day. He looked at his watch. I was late.'],
    end: ['He went a long way. I measured it. Ten metres.', null, null, 'He asked why I came so far, for people I had not seen in twenty years. I said, you wrote.', 'I went back to the old gate. They had made it higher. I asked somebody for a cup of tea.', 'Then I took a run-up.', 'I did not spill one drop.']
  });
  STORIES.ayasha = tell({
    who: 'AYASHA \u2022 THE FALCON', accent: '#7fd0ff', title: 'EYES IN THE SKY', endTitle: 'ANY TEACHERS?', art: 'ALL CLEAR', fx: { op6: 'sting' },
    letter: 'You were our lookout. Look again. He is coming.',
    op: ['A village on a cliff. I train where the ground ends. It keeps the footwork honest.', 'Ayasha. Black belt. I can count the stitches on your glove from across the hall.', 'People tell me, watch your step. I watch everything else. The step looks after itself.', 'Class Ten. I had the desk by the window. That was a position of great responsibility.', 'I was the lookout. I could see a teacher coming from two buildings away. Falcon, they said.', 'There was only one I never saw coming. The principal.', 'Then one morning, I leaned out over the edge, and the wind asked me what I was waiting for.', 'The letter fell out of a clear sky. I caught it without looking up. I had seen it for a mile.', 'Vickey. He never once got caught. He never once said thank you.', 'Everybody asks what it feels like to fly.', 'It feels like stepping off, and not being sorry.'],
    door: [null, 'I bowed. Then I looked for the opening. There is always an opening. This one was very small.', null, 'I had seen him from two buildings away.'],
    att: [null, null, null, 'Kedraj. The principal. I never saw him coming. Not then. Not now.'],
    end: ['When he fell, I was already looking past him. The lookout never watches the fight.', null, null, 'He said, thank you. It was twenty-two years late. I made him say it twice.', 'I kept the high roof over the school, every night for a month. Nothing came. That is what a good lookout sees.', 'Then somebody shouted up to me, any teachers?', 'All clear. I have never been so happy to say two words.']
  });
  STORIES.laxman = tell({
    who: 'KEDRAJ \u2022 THE PRINCIPAL', accent: '#ff2a3a', title: 'FOUR HUNDRED YEARS OF SCHOOL', endTitle: 'IN THE MARGIN', art: 'CLASS DISMISSED',
    letter: 'See me after class.', letterBy: 'kedraj',
    op: ['Aldermoor. I have kept a school for four hundred years. Nobody has ever closed a door quietly.', 'Kedraj. The principal. They say I drink blood. It is a very small part of the job.', 'I have outlived nine kings, four flags, and every single excuse.', 'Class Ten was the worst I ever had. They talked. They ate samosas. So I gave them new names, in red ink.', 'Write a name in red, and it belongs to you. Tiger. Mouse. Cat.', 'They thought it was a joke. Children do.', 'For twenty-two years I let the names ripen. Then one night, all of them began to move.', 'They sent letters to everybody. Not to me. I found one anyway. There was a spelling mistake. I corrected it.', 'The quiet boy at the back had been writing. I wrote back.', 'Twenty-two years of homework.', 'I have come to collect it.'],
    door: ['Nine of them, corrected. Neatly. I did not even crease my cape.', 'Cat. He never raised his hand in my class. He had raised it now. I was almost proud.', 'The door was open. I was invited.', 'In my condition, that matters.'],
    att: ['It should have been over. Then I heard my own bell.', 'I had not rung it.', 'I knew those footsteps. I have walked like that for four hundred years.', 'One name was left in the register. I checked it twice. It was mine.'],
    shout: 'Present, Sir.',
    end: ['I had them all. Every beast. Every name. The room was very quiet. I had always wanted a quiet room.', 'I opened the register to close the account. And there, in the margin, in a child\u2019s handwriting, was one more name.', 'The boy looked up at me. \u201CYou gave all of us a name, Sir,\u201D he said. \u201CWe gave you one, too.\u201D', 'Danger Sir. For twenty-two years, that was my nickname. Nobody had ever told me.', 'There was a small drawing next to it. A cape. Two teeth. In the drawing, I was smiling.', 'I closed the book. Class dismissed. I gave them no homework.', 'They will never know what that cost me.'],
    by: { wet: 'And that night, in an empty school, the principal hung up one small drawing.', won: 'And that night, in an empty school, the principal hung up one small drawing.', lost: 'And that night, in an empty school, the principal hung up one small drawing.' }
  });
  // (upright phones) where the subject of the usual compositions stands
  const USUAL = { op1: 32, op3: 28, op5: 62, op6: 42, op7: 50, op9: 50, door2: 34, end1: 34, end4: 34, end5: 58, end6: 48 };
  const SHARED = { op8: 25, door3: 42, att1: 62, end3: 34 };
  for (const [n, x] of Object.entries(SHARED)) FOCUS[SH + n] = USUAL[SH + n] = x;
  const FOCI = { sumit: FOCUS };
  for (const id of Object.keys(STORIES)) FOCI[id] = FOCI[id] || USUAL;
  FOCI.munna = Object.assign({}, USUAL, { op9: 66 });
  root.BR_STORIES = { LAYOUTS, STORIES, FOCUS: FOCI };
})(typeof window !== 'undefined' ? window : globalThis);
