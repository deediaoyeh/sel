// SEL 五大核心分類與預設題庫 (CASEL Framework)
window.SEL_CATEGORIES = {
  self_awareness: { label: '自我覺察', emoji: '💛', color: '#F59E0B', bg: '#FEF3C7' },
  self_management: { label: '自我管理', emoji: '💙', color: '#3B82F6', bg: '#DBEAFE' },
  social_awareness: { label: '社會覺察', emoji: '💗', color: '#EC4899', bg: '#FCE7F3' },
  relationship: { label: '人際關係', emoji: '💚', color: '#10B981', bg: '#D1FAE5' },
  decision: { label: '負責任決定', emoji: '💜', color: '#8B5CF6', bg: '#EDE9FE' }
};

window.DEFAULT_SEL_CARDS = [
  { id: 'sa1', category: 'self_awareness', status: 'approved', quote: '情緒沒有好壞之分，每一種感受都在提醒我此刻需要什麼。', mission: '閉上眼深呼吸 3 次，幫現在的心情取一個天氣名稱。', question: '如果這個情緒會說話，它想告訴我什麼？' },
  { id: 'sa2', category: 'self_awareness', status: 'approved', quote: '我不必完美才值得被喜歡，真實的自己就已經很有力量。', mission: '說出一個自己最近做得很棒的小特質。', question: '今天我有哪個時刻覺得自己還不錯？' },
  { id: 'sa3', category: 'self_awareness', status: 'approved', quote: '承認「我現在有點累」，也是一種了不起的自我誠實。', mission: '轉動肩膀 5 圈，感受身體緊繃與放鬆的差別。', question: '我的身體現在最需要休息還是動一動？' },
  { id: 'sa4', category: 'self_awareness', status: 'approved', quote: '我的價值不會因為一次失誤而減少，學習本來就有高低起伏。', mission: '回想一件最近遇到的困難，找出自己在其中學會的一件事。', question: '這件事讓我更了解自己的哪個部分？' },
  { id: 'sa5', category: 'self_awareness', status: 'approved', quote: '當我願意先傾聽自己，內心就會多出一份安定的空間。', mission: '放下手機 1 分鐘，純粹注意自己的呼吸節奏。', question: '今天什麼事情最容易吸引我的注意力？' },
  { id: 'sa6', category: 'self_awareness', status: 'approved', quote: '每個人的步調不同，我正在自己的時區裡穩穩前進。', mission: '寫下一件「今天只要完成就很棒」的小目標。', question: '我可以如何溫柔地鼓勵今天的自己？' },

  { id: 'sm1', category: 'self_management', status: 'approved', quote: '在情緒升起與做出反應之間，永遠有一段我可以選擇的空白。', mission: '練習「4-4-4 呼吸法」：吸氣 4 秒、停留 4 秒、吐氣 4 秒。', question: '下次感覺快生氣或焦慮時，我的暫停訊號是什麼？' },
  { id: 'sm2', category: 'self_management', status: 'approved', quote: '把大任務拆成小步驟，焦慮就會變成可以掌握的行動。', mission: '挑出待辦事項中最簡單的一步，現在花 1 分鐘啟動它。', question: '做完這小小的一步後，感覺有什麼變化？' },
  { id: 'sm3', category: 'self_management', status: 'approved', quote: '專注在「我能控制的事」，把無法控制的事輕輕放手。', mission: '喝一口溫水，順便整理桌上最亂的 3 樣物品。', question: '今天有哪些事其實不需要我過度擔心？' },
  { id: 'sm4', category: 'self_management', status: 'approved', quote: '休息不是偷懶，而是為了讓心靈重新充飽電。', mission: '站起來伸懶腰 20 秒，讓視線離開螢幕看遠方。', question: '什麼小活動能幫我在 5 分鐘內快速回血？' },
  { id: 'sm5', category: 'self_management', status: 'approved', quote: '我有能力安撫自己的緊張，就像安慰最好的朋友一樣。', mission: '雙手輕輕拍拍肩膀，告訴自己「沒關係，慢慢來」。', question: '如果好朋友遇到一樣的壓力，我會對他說什麼？' },
  { id: 'sm6', category: 'self_management', status: 'approved', quote: '穩定的習慣來自每天微小卻不間斷的選擇。', mission: '設定一個今晚想提早 15 分鐘關掉螢幕的小約定。', question: '今天哪個小習慣讓我感覺生活更有秩序？' },

  { id: 'so1', category: 'social_awareness', status: 'approved', quote: '每個人背後都有我們看不見的故事，多一份理解就少一份誤會。', mission: '今天觀察一位同學，默默找出他一個值得欣賞的優點。', question: '別人用不同方式做事時，背後可能有什麼原因？' },
  { id: 'so2', category: 'social_awareness', status: 'approved', quote: '真正的同理心，是先接住對方的感受，而不是急著給建議。', mission: '今天聽別人說話時，先專心點頭並複誦一次他的重點。', question: '我最希望別人如何傾聽我的煩惱？' },
  { id: 'so3', category: 'social_awareness', status: 'approved', quote: '一句微小的肯定，可能會照亮別人一整天的心情。', mission: '今天對身邊一個人說出具體的感謝或讚美。', question: '最近誰曾給過我一個溫暖的小幫助？' },
  { id: 'so4', category: 'social_awareness', status: 'approved', quote: '差異讓世界更豐富，我們不需要相同也能互相尊重。', mission: '試著從不同立場思考今天看到的一則事件。', question: '如果是不同背景的人，會怎麼看這件事？' },
  { id: 'so5', category: 'social_awareness', status: 'approved', quote: '留意安靜的角落，有時最需要關心的人正默默不語。', mission: '今天主動向一位平常較少交談的夥伴打個招呼。', question: '身邊有沒有誰最近看起來特別辛苦？' },
  { id: 'so6', category: 'social_awareness', status: 'approved', quote: '善意會像漣漪一樣擴散，從我這裡就可以開始。', mission: '為下一位使用公共空間或門的人多留心一步。', question: '今天我能做哪一件不費力卻很溫暖的小善舉？' },

  { id: 're1', category: 'relationship', status: 'approved', quote: '清楚說出自己的需要與界線，是健康關係的起點。', mission: '練習用「我覺得…我希望…」的句型表達一個想法。', question: '在人際互動中，我有哪些界線希望被尊重？' },
  { id: 're2', category: 'relationship', status: 'approved', quote: '尋求協助不是軟弱，而是懂得與團隊分享力量的智慧。', mission: '今天遇到卡關時，主動問一位同學或師長的意見。', question: '有哪些時候「一起合作」比單打獨鬥更快樂？' },
  { id: 're3', category: 'relationship', status: 'approved', quote: '真誠的道歉與接納，能讓裂縫變成更堅固的連結。', mission: '如果有未解的小尷尬，今天先釋出一個友善的微笑。', question: '面對意見不合時，我通常如何保護彼此的關係？' },
  { id: 're4', category: 'relationship', status: 'approved', quote: '好的溝通不只是說話，還包括讀懂語氣背後的善意。', mission: '傳一則簡短的關心訊息給家人或好朋友。', question: '哪位朋友總是能讓我在相處時感到安心？' },
  { id: 're5', category: 'relationship', status: 'approved', quote: '說「不」的時候保持溫柔，是我對自己與他人的尊重。', mission: '檢視今天是否有超出負荷的請求，練習禮貌調整時間。', question: '答應別人之前，我通常有沒有先問過自己的體力？' },
  { id: 're6', category: 'relationship', status: 'approved', quote: '共同慶祝彼此的小成就，會讓快樂變成兩倍。', mission: '今天聽到別人分享好消息時，給他一個真誠的掌聲。', question: '最近一次和別人一起開心大笑是什麼時候？' },

  { id: 'de1', category: 'decision', status: 'approved', quote: '做決定前先停 3 秒，想想這個選擇對自己和他人有什麼影響。', mission: '今天面對一個選擇時，先列出「這樣做之後會發生什麼」。', question: '我今天做的哪個決定最符合我想成為的樣子？' },
  { id: 'de2', category: 'decision', status: 'approved', quote: '為自己的選擇負起責任，就代表我握有改變的主導權。', mission: '檢視一件拖延的小事，決定「現在做」或「排定時間做」。', question: '如果重來一次，昨天的哪個決定可以做得更貼心？' },
  { id: 'de3', category: 'decision', status: 'approved', quote: '短期舒服的事不一定長久，選擇對未來有益的小步吧。', mission: '在滑手機與重要小事之間，先選重要小事做 5 分鐘。', question: '一週後的我，會感謝今天的我做了什麼選擇？' },
  { id: 'de4', category: 'decision', status: 'approved', quote: '犯錯後勇敢修正，比從不犯錯更需要勇氣。', mission: '如果今天有小失誤，直接面對並想出一個補救方案。', question: '這次經驗教會我下次可以怎麼調整做法？' },
  { id: 'de5', category: 'decision', status: 'approved', quote: '公平與誠實，會讓我在做每個決定時都睡得更安穩。', mission: '做一個不需別人監督、自己也覺得很正直的小決定。', question: '在沒有人看到的時候，我最重視哪個價值觀？' },
  { id: 'de6', category: 'decision', status: 'approved', quote: '先收集事實再下判斷，能幫我避開許多不必要的衝動。', mission: '看到網路資訊時，先查證來源再決定要不要相信。', question: '我最近有沒有因為太快下結論而誤會什麼事？' }
];
