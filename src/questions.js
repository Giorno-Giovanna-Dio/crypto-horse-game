// Both phones pick the same question (from a hash of the two ids),
// so the pair has something to talk about right away.
export const QUESTIONS = [
  ['今年最讓你意外的一件事？', 'What surprised you most this year?'],
  ['如果明天不用上班，你會去哪裡？', 'No work tomorrow. Where do you go?'],
  ['最近一次熬夜是為了什麼？', 'What kept you up late most recently?'],
  ['你會想把哪個習慣傳給十二年後的自己？', 'Which habit do you want to pass to yourself 12 years from now?'],
  ['你最近在學什麼？', 'What are you learning right now?'],
  ['你第一份工作是什麼？', 'What was your first job?'],
  ['你最常推薦給朋友的一樣東西？', 'What do you recommend to friends the most?'],
  ['有什麼事你很想做，但還沒開始？', 'What do you want to do but have not started yet?'],
  ['台北你最喜歡的一個角落？', 'Your favourite corner of Taipei?'],
  ['如果要開一家店，你會賣什麼？', 'If you opened a shop, what would you sell?'],
  ['你最近改變想法的一件事？', 'Something you recently changed your mind about?'],
  ['你的馬年願望是什麼？', 'What is your wish for the Year of the Horse?'],
  ['最近讓你笑出來的一件小事？', 'A small thing that made you laugh lately?'],
  ['你怎麼認識 Jason 的？', 'How did you meet Jason?'],
  ['你小時候想當什麼？', 'What did you want to be as a kid?'],
  ['你會帶哪三樣東西去無人島？', 'Three things you bring to a desert island?'],
  ['如果能和任何人吃一頓飯，你選誰？', 'Dinner with anyone. Who?'],
  ['最近一次感到被幫助是什麼時候？', 'When did someone last really help you?'],
  ['你覺得自己哪一點最像馬？', 'In what way are you most like a horse?'],
  ['你今天為什麼來？', 'Why did you come today?'],
];

export function questionFor(a, b) {
  const key = a < b ? a + b : b + a;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return QUESTIONS[h % QUESTIONS.length];
}
