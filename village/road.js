/* The village when she comes to it by the old road, with the red cloth in her bag. Only used when the page is opened with #road. */
export const ROAD = {
  title: 'It is market day. The girl in the red coat stood by the fountain here, and nobody believed her. Somebody must remember.',
  in: ['It smells of bread, goat. Stay close.'],
  start: ['That is the fountain. She stood right there.', 'Somebody here has to be old enough to remember.'],
  ask: 'Did you know a girl in a red coat?',
  hint: 'Ask the stallholders about the girl in the red coat',
  // everybody else has only heard of it
  heard: {
    baker: 'With the giant hand? My grandmother told me that one, to make me eat. Ask Odo at the lamp stall. He is older than the bridge.',
    fruit: 'It is only a story, love. Odo gets cross when people tell it. I never found out why.',
    cheese: 'A hand as big as a house! We used to play that, by the fountain. One of us was always the hand. Odo never would.',
    fisher: 'My sister Ysolde can tell you. She climbed that tower to look for the hand, and she never really came down.',
    miller: 'Before my time. Odo was a boy then. So was the river, nearly.',
    hens: 'Is it true? Is it really true? How big was its thumb?',
    gate: 'A child, going up the pass alone? Not while I have had this gate. Ysolde kept the book before me. Ask her.',
  },
  odo: ['A red coat. I was seven. She stood there, by the fountain, and she told everybody that a hand had moved.', 'We laughed. I laughed the loudest. Then she went round every stall and asked for rope, and not one of us asked her why.', 'You saw it. The hand. It is there.', 'Then take a light. No, put your coins away. It is sixty years late as it is.'],
  odoPick: ['And then?', 'I saw it. It made us a bridge.', 'It was only stuck.', 'Take the lantern'],
  odoAfter: 'Go up and tell Ysolde. The tall tower, up the great stair and left. She was the only one of us who did not laugh.',
  tower: ['The old road? Nobody has come by the old road since her.', 'I did not laugh. But I did not say anything either. That is worse, I think. So I have sat up here ever since, and watched for it.', 'Last night it stood up. I saw it against the stars, and I thought: there, now I am old and mad.', 'She came back two days later, with no coat, and went up over the snow on her own. It is two days, climbing. I watched her light until it was over the top.', 'She never told us her name. But she stood just like that, with her chin out.'],
  towerPick: ['I saw it too', 'You are not mad', 'Where did she go?', 'Then that is my way home', 'Goodbye'],
  weaver: ['Where did you get this? That is good red wool, and old. Somebody cut up a child’s coat.', 'It wants to be warm again. Give me a moment. There: a cloak for the pass, and her red on the inside, where only you will know.'],
  weaverPick: ['She needed rope', 'Put it on'],
  weaverAsk: 'Show her the red cloth',
  gate: 'Home is over the pass, and there is no other road. ',
  first: 'Not yet. Ysolde has watched you from the tower since you came out of the wood. She says nobody goes over the pass before she has talked to them. Up the great stair, then left.',
  end: ['Two days, climbing', 'She did it alone, in the cold, with no coat. You have a cloak, a light, a loaf and a goat. Next: the snow.'],
};
