// Frontend fixtures only. Replace these with server-provided data during integration.
window.TuekDemoData = {
  messages: [
    { name: 'user1', text: 'That was a perfect drop!', time: '2 min' },
    { name: 'user2', text: 'Can anyone beat 19 floors?', time: '1 min' },
    { name: 'user1', text: 'One more try. I can feel it.', time: 'just now' }
  ],
  rankings: [
    { id: 'user1', name: 'user1', score: 19, likes: 10, liked: false, replies: [] },
    { id: 'userTime', name: 'userTime', score: 17, likes: 1, liked: true, replies: [
      { name: 'user1', text: 'So close! You’ll get 19 next time.', time: '2 min' }
    ] },
    { id: 'skyline', name: 'skyline', score: 15, likes: 8, liked: false, replies: [] },
    { id: 'blockparty', name: 'blockparty', score: 12, likes: 6, liked: false, replies: [] }
  ],
  // A separate illustrative week dataset; these are not live rankings.
  weeklyRankings: [
    { id: 'userTime', score: 17 }, { id: 'skyline', score: 15 },
    { id: 'user1', score: 13 }, { id: 'blockparty', score: 12 }
  ]
};
