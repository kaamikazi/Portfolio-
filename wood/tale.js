/* What is said, and what the echo does. She tied the cloth on her way from the market to the well; we find it from the other end,
   so her story runs backwards. A line with ~ is hers. Places are [s, t], as in land.js. */
export const TALE = {
  wake: ['This is not the valley.', 'It is dark here. Stay close, goat.'],
  lost: ['Goat! Not again. Wait for me!'],
  fly: ['Oh. Hello, little lights.', 'They like the hat.'],
  found: ['There you are. What are you eating?', 'Red cloth. There is more of it.'],
  well: { stand: [-49.4, -2.4], face: [-51, 0], mood: 'hold', wait: 7, back: [[-46, 1.6], [-42, .6]], lines: ['Red cloth. The same as on the hand.', '~There. That is the last one.', '~Now nobody else can fall in.', 'Who said that?'] },
  trees: { stand: [-37, -3], face: [-39.2, -5.2], mood: 'hold', wait: 5, back: [[-33.6, -1.4], [-31, -2.6]], lines: ['~One more tree. Then the well.', 'She is walking backwards.', 'No. We are. This is the end of her story.'] },
  tree: { stand: [-31.4, -3.4], face: [-29, -1], mood: '', wait: 9, lines: ['~This one creaked at me. So I tied it up.', 'She tied up a tree.'] },
  log: ['Mind your feet, goat.'],
  camp: { stand: [-16.4, 4.4], face: [-14.6, 2.6], mood: 'sit', wait: 10, back: [[-13.4, 1.2], [-11.4, -2]], lines: ['~I will only sit down for a minute.', '~It is cold. There is not much coat left.', 'She was cutting up her own coat.', 'All that red cloth, on the hand too. It was one small coat.'] },
  arm: { stand: [-10.6, -8.2], face: [-7, -5], mood: 'wave', wait: 9, lines: ['Goat. Do not move.', 'It is a hand. There is another one!', '~It moved when I walked past. So I tied it down.', '~I cried the whole time. But I tied it.', 'It is not angry. It is only stuck, like the first one.'] },
  free: ['It is getting up!'],
  bridge: ['It made us a bridge.'],
  warm: ['It is warm.', 'You can feel it breathing.'],
  help: { stand: [23, -4], face: [15, -6], mood: 'wave', wait: 8, back: [[28, -1.8], [33, 2]], lines: ['~I asked if somebody would come and help me carry the rope.', '~Nobody came.', 'Look, goat. It is getting light.'] },
  edge: { stand: [45.4, 1.6], face: [52, -8], mood: '', wait: 99, lines: ['A market! Look at all the roofs.', '~I told them. Right there, by the fountain.', '~I said there was a hand as big as a house.', '~And everybody laughed.', '~Fine. Then I will do it all by myself.', 'So this is where it starts.'] },
  turn: ['I saw the hand. I saw both of them.', 'I believe you.'],
  last: ['Come on, goat.', 'Somebody down there should hear about this.'],
};
export const HINTS = { walk: ['Click where to walk, or use the arrow keys', 'Tap where to walk, or hold to steer'], bell: ['Follow the bell', 0], follow: ['Follow the red cloth', 0], knot: ['Click the red knot. The goat eats anything', 'Tap the red knot. The goat eats anything'], more: ['Two more knots', 0], one: ['One more knot', 0], cross: ['Walk over its arm', 0], up: ['Follow the road up to the ridge', 0] };
