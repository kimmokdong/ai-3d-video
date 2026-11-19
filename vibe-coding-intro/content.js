// (가) 내용 뼈대. 제목과 강사 이름은 아래 두 줄에서 바꾼다.
export const CONTENT = {
  title: '바이브코딩으로 수업 자료 만들기',
  presenter: '강사: 현승쌤',
  duration: 30,
  scenes: [
    { id: 's1', label: '말로 만드는 수업 자료', start: 0, end: 5 },
    { id: 's2', label: 'HTML 슬라이드', start: 5, end: 12.5 },
    { id: 's3', label: '모션그래픽 영상', start: 12.5, end: 20 },
    { id: 's4', label: '교육용 게임', start: 20, end: 26.5 },
    { id: 's5', label: '오늘 만들 세 가지', start: 26.5, end: 30 },
  ],
  captions: [
    { id: 'cap_title', role: 'title', t0: 0.1, t1: 4.6 },
    { id: 'cap_slides', text: '① HTML 슬라이드 만들기', t0: 5.1, t1: 12.1 },
    { id: 'cap_video', text: '② 모션그래픽 영상 만들기', t0: 12.6, t1: 19.6 },
    { id: 'cap_game', text: '③ 교육용 게임 만들기', t0: 20.1, t1: 26.1 },
    { id: 'cap_final', text: '오늘, 말로 세 가지를 만들어 봅니다', role: 'final', t0: 26.6, t1: 30 },
  ],
  bubbles: [
    { id: 'bubble_intro', text: '이런 거 만들어 줘!', t0: 2.2, t1: 4.5 },
    { id: 'bubble_slides', text: '발표 슬라이드 만들어 줘!', t0: 5.3, t1: 6.35 },
    { id: 'bubble_video', text: '모션그래픽 영상 만들어 줘!', t0: 12.8, t1: 13.85 },
    { id: 'bubble_game', text: '수업용 게임 만들어 줘!', t0: 20.3, t1: 21.35 },
  ],
  appearances: { slides: [6.4, 6.7, 7.0], video: [13.9, 14.2], game: [21.4, 21.7] },
  events: { laptopLand: 0.4, screenOn: 1.2, typing: [2.2, 5.3, 12.8, 20.3], slideTurns: [9.5, 10.8], clapper: 15.6, stars: [23.2, 24.1, 25.0], finale: 27.3 },
  // §2의 내용 소리. 스타일 소리는 sound.json에 별도로 둔다.
  sound: {
    pop: 'sfx:kit/pop.ogg', ding: 'sfx:ding/fs-571513-soft-notifications-bell-ding-d.ogg',
    typing: 'sfx:typing/fs-447909-keyboard-typing.ogg', tick: 'sfx:kit/tick.ogg',
    clap: 'sfx:kit/click.ogg', impact: 'sfx:kit/impact.ogg',
  },
};
