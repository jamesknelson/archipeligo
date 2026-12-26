/* All the words. Every entry is [English, Japanese]; {x} is filled in by T(). */
(function () {
  const A = globalThis.Archi;

  const W = {
    // names
    kelp: ['Kelp', 'ケルプ'], scrap: ['Scrap', 'スクラップ'], oil: ['Oil', '石油'], nanites: ['Nanites', 'ナノマシン'], uranium: ['Uranium', 'ウラン'],
    skiff: ['Skiff', 'スキフ'], gunboat: ['Gunboat', 'ガンボート'], support: ['Support ship', '支援艦'], manta: ['Manta', 'マンタ'],
    sentinel: ['Sentinel', 'センチネル'], disrupter: ['Disrupter', 'ディスラプター'], mothership: ['Mothership', 'マザーシップ'], leviathan: ['Leviathan', 'リヴァイアサン'],
    harbor: ['Harbor', '港'], harvester: ['Harvester', '採取機'], rig: ['Oil rig', '石油リグ'], factory: ['Factory', '工場'],
    concentrator: ['Concentrator', '濃縮施設'], tower: ['Gun tower', '砲塔'], laser: ['Laser tower', 'レーザー塔'], locks: ['Locks', '水門'],
    color0: ['Ember', 'エンバー'], color1: ['Sulfur', 'サルファー'], color2: ['Frost', 'フロスト'], color3: ['Bone', 'ボーン'],
    scrapgun: ['Scrap gun', 'くず鉄銃'], cannon: ['Autocannon', '機関砲'], torpedo: ['Torpedoes', '魚雷'], depth: ['Depth charges', '爆雷'],
    arc: ['Arc prongs', '放電'], missile: ['Missiles', 'ミサイル'], laserW: ['Laser', 'レーザー'],

    // one-line descriptions
    d_skiff: ['Fast and cheap. The only ship that can build away from your harbor, or take buildings apart.', '速くて安い。港から離れた場所に建設したり、建物を解体したりできる唯一の船。'],
    d_gunboat: ['Cheap firepower, made of nothing but scrap. Outclassed later on.', 'スクラップだけで造れる安い戦力。後半は力不足になる。'],
    d_support: ['Unarmed. Repairs your ships within {n} edges at the start of your turn.', '武装なし。ターン開始時、{n}辺以内の味方の船を修理する。'],
    d_manta: ['A submarine. Nobody sees it until it fires or sonar finds it, and it sails under everything. The only target it can hit on land is a harbor.', '潜水艦。攻撃するか、ソナーに見つかるまで敵には見えない。どの船の下もくぐれる。陸の上で攻撃できるのは港だけ。'],
    d_sentinel: ['Sonar finds Mantas within {n} edges. Guides Mothership missiles. The only target it can hit on land is a harbor.', 'ソナーで{n}辺以内のマンタを見つける。マザーシップのミサイルも誘導する。陸の上で攻撃できるのは港だけ。'],
    d_disrupter: ['Fast, but has to get right up close. Cripples big ships, towers and industry.', '速いが、隣接しないと攻撃できない。大型艦・塔・産業施設に大打撃を与える。'],
    d_mothership: ['Missiles fly over mountains. With a Sentinel or Leviathan within {n} edges of the target, they reach much further.', 'ミサイルは山を越える。目標から{n}辺以内に味方のセンチネルかリヴァイアサンがいれば、はるか遠くまで届く。'],
    d_leviathan: ['Reactor battleship. Fires its laser twice a turn.', '原子炉を積んだ戦艦。1ターンに2回レーザーを撃てる。'],
    d_harbor: ['On coastal land. Launches, repairs and supplies ships. Its channels let torpedoes in. Lose your last one and you are finished.', '海に面した陸に建設。船の建造・修理・補給を担う。水路から魚雷が届く。最後の港を失うと敗北。'],
    d_harvester: ['On kelp or scrap. Gathers everything there except oil.', 'ケルプかスクラップのあるタイルに建設。石油以外を採取する。'],
    d_rig: ['On oil, at sea or on land. Pumps it up.', '海や陸の油田に建設。石油をくみ上げる。'],
    d_factory: ['On land. When you end your turn, turns 1 scrap and 1 oil into nanites. Makes more the longer it runs.', '陸に建設。ターン終了時、スクラップ1と石油1をナノマシンに変える。動かし続けるほど生産量が増える。'],
    d_concentrator: ['On uranium. When you end your turn, turns 1 nanite and 1 oil into uranium. Makes more the longer it runs.', 'ウラン鉱床に建設。ターン終了時、ナノマシン1と石油1をウランに変える。動かし続けるほど生産量が増える。'],
    d_tower: ['On land. Hits a ship within {r} edges for {n}.', '陸に建設。{r}辺以内の船1隻に{n}ダメージ。'],
    d_laser: ['On land. Hits a ship within {r} edges for {n}.', '陸に建設。{r}辺以内の船1隻に{n}ダメージ。'],
    d_locks: ['In a passage between two pieces of land. Only your own ships can pass.', '陸と陸の間の水路に建設。自分の船だけが通れる。'],

    // tiles
    t_mount: ['Mountain', '山'], t_land: ['Wasteland', '荒れ地'], t_city: ['Ruined city', '廃墟の街'], t_sunk: ['Sunken city', '水没した街'], t_sea: ['Open sea', '海'],
    t_none: ['Nothing to harvest.', '採れるものはない。'],
    t_free: ['Room for a building.', '建物を建てられる。'],
    t_mountNote: ['Stops everything but missiles. Nothing can be built here.', 'ミサイル以外の攻撃をさえぎる。何も建てられない。'],
    t_uses: ['Needs: {list}.', '必要な建物：{list}。'],

    // the version before this one
    oldGames: ['Continue games from the first edition', '初版のゲームをつづける'],

    // setup
    tagline: ['The sea took everything. Take it back.', '海がすべてを奪った。奪い返せ。'],
    mapSize: ['Map', 'マップ'], small: ['Small', '小'], medium: ['Medium', '中'], large: ['Large', '大'], huge: ['Huge', '特大'],
    players: ['Players', 'プレイヤー'], human: ['Human', '人間'], ai: ['Computer', 'AI'], off: ['Empty', 'なし'],
    level0: ['Calm', 'おだやか'], level1: ['Normal', 'ふつう'], level2: ['Fierce', '手ごわい'],
    skill: ['Skill', '強さ'], language: ['Language', '言語'], name: ['Name', '名前'], seat: ['Seat {n}', '席{n}'],
    start: ['Start game', 'ゲーム開始'], resume: ['Continue', 'つづきから'], shuffle: ['New map', '別のマップ'],
    howto: ['How to play', '遊び方'],

    // play
    build: ['Build', '建設'], ships: ['Ships', '造船'], next: ['Next ship', '次の船'],
    undo: ['Undo', '元に\u200b戻す'], end: ['End turn', 'ターン\u200b終了'], fire: ['Fire', '攻撃'], close: ['Close', '閉じる'],
    round: ['Round {n}', 'ラウンド{n}'],
    portCount: ['Harbors: {n}', '港：{n}'],
    thinking: ['{name} is thinking', '{name}が考え中'],
    yourTurn: ['Your turn, {name}', '{name}の番です'],
    passTo: ['Pass to {name}', '{name}に渡してください'], ready: ['Start my turn', 'ターンを始める'],
    hint: ['Destroy every enemy harbor. Start with a harvester or an oil rig.', '敵の港をすべて破壊せよ。まずは採取機か石油リグを建てよう。'],
    pickSite: ['Tap a marked place to build.', '印のついた場所をタップして建設。'],
    noSite: ['Nowhere to build this. Build beside a harbor, or bring a Skiff alongside.', '建設できる場所がありません。港の隣か、スキフを横づけした場所に建てられます。'],
    pickBerth: ['Tap a marked edge beside a harbor. New ships can act next turn.', '港に接する印のついた辺をタップ。新しい船は次のターンから動けます。'],
    noBerth: ['No free water beside your harbors.', '港のまわりに空いた水路がありません。'],
    tooDear: ['Not enough: {list}', '不足：{list}'],
    chooseBuild: ['Choose what to build.', '建てるものを選んでください。'],
    chooseShip: ['Choose a ship to launch.', '造る船を選んでください。'],
    hp: ['Hull {n}/{m}', '耐久 {n}/{m}'], moves: ['Moves {n}/{m}', '移動 {n}/{m}'],
    range: ['Range {n}', '射程 {n}'], canFire: ['Ready to fire', '攻撃可能'], hasFired: ['Done for this turn', '行動済み'],
    noTargets: ['No target in range', '射程内に敵なし'],
    tapTarget: ['Tap a ringed enemy to aim', '印のついた敵をタップして照準'],
    masked: ['In range, but land is in the way', '射程内だが、地形にさえぎられている'],
    eats: ['Eats {n} kelp', 'ケルプ消費 {n}'], tooHungry: ['Your fleet would eat more kelp than you bring in.', 'ケルプの消費が収入を上回ります。'],
    starving: ['Not enough kelp. Every ship loses {n} hull.', 'ケルプ不足。全艦の耐久が{n}減少。'],
    lowKelp: ['Kelp runs out next turn, and ships will take damage', '次のターンにケルプが尽き、船が損傷します'],
    shots: ['Shots {n}/{m}', '攻撃 {n}/{m}'], unseen: ['Hidden', '潜航中'], surfaced: ['Surfaced: everyone can see it until your next turn', '浮上中：次の自分の番まで全員に見える'],
    reachFar: ['{n} with a spotter', '誘導時は{n}'], heals: ['Repairs {n}', '修理 {n}'], sonarN: ['Sonar {n}', 'ソナー {n}'],
    level: ['Level {n}/{m}', 'レベル {n}/{m}'], makes: ['{a} → {b}', '{a} → {b}'], idleNow: ['Switched off', '停止中'],
    turnOn: ['Switch on', '動かす'], turnOff: ['Switch off', '止める'], toAuto: ['Set to automatic', '自動にする'], toManual: ['Set to manual', '手動にする'],
    autoNote: ['Automatic: fires at the nearest enemy when you end your turn.', '自動：ターン終了時に最も近い敵を攻撃する。'],
    manualNote: ['Manual: you choose what it fires at, once a turn.', '手動：1ターンに1回、目標を選んで攻撃する。'],
    towerFired: ['Manual: it has fired this turn.', '手動：このターンは攻撃済み。'],
    takeDown: ['Scrap it', '解体する'], tendNote: ['A Skiff beside it could take it apart or build something else here.', 'スキフを横づけすると、解体や建て替えができる。'],
    growNote: ['Rises every {n} turns it runs. Each hit costs it a level.', '{n}ターン動かすごとに上がり、攻撃を受けるたびに1下がる。'],
    strong: ['Strong against {x}', '{x}に強い'], weak: ['Weak against {x}', '{x}に弱い'], kTower: ['towers and locks', '塔と水門'], kWorks: ['industry', '産業施設'],
    aim: ['{a} attacks {b}', '{a}が{b}を攻撃'], deal: ['Deals {n}', '与ダメージ {n}'], take: ['Takes {n} back', '反撃 {n}'],
    sinks: ['Destroys it', '撃破'], noReply: ['No return fire', '反撃なし'],
    loot: ['Salvage', '回収'],
    lastPort: ['{name} is down to one harbor', '{name}の港は残り1つ'],
    out: ['{name} is out of the game', '{name}が脱落しました'],
    wins: ['{name} wins!', '{name}の勝利！'], winLast: ['The last harbor standing, in round {r}', 'ラウンド{r}、最後の港を守り抜いた'],
    sunk: ['Destroyed', '撃破'], lost: ['Lost', '損失'], portsH: ['Harbors', '港'], again: ['New game', '新しいゲーム'], look: ['Look at the map', '地図を見る'],

    // games by link
    taking: ['Take turns', '交代のしかた'], oneDevice: ['One device', '1台で'], byLink: ['By link', 'リンクで'],
    linkNote: ['After each turn you send a link to the next player, who can be anywhere. On this device you play {name}.', '自分の番が終わったら、次の人にリンクを送ります。離れていても遊べます。この端末では{name}を操作します。'],
    myLinks: ['Games by link', 'リンクで対戦中'], yours: ['Your turn', 'あなたの番'], remove: ['Remove', '削除'], sure: ['Remove?', '削除する？'],
    sendTo: ['Pass to {name}', '{name}に番を渡す'],
    sendNote: ['Send {name} this link. It shows what happened, then starts their turn.', '{name}にこのリンクを送ってください。開くと、これまでの動きが流れてから番が始まります。'],
    send: ['Send link', 'リンクを送る'], copy: ['Copy link', 'リンクをコピー'], copied: ['Copied', 'コピーしました'],
    goBack: ['Back to my turn', '自分の番に戻る'],
    sureEnd: ['End your turn?', 'ターンを終了しますか？'], sureEndNote: ['A computer player moves next, so you cannot take this back.', '次はコンピューターが動くので、あとから取り消せません。'], keepOn: ['Keep playing', 'まだ続ける'],
    waiting: ['Waiting for {name}', '{name}の番を待っています'],
    linkText: ['arkiperago: your turn, {name}', 'arkiperago：{name}の番です'], linkOver: ['arkiperago: see how it ended', 'arkiperago：決着がつきました'],
    // previews in chat apps
    pageTurn: ['Player {n}\u2019s turn ({color})', 'プレイヤー{n}（{color}）の番です'],
    pageTurnNote: ['Open to see what happened and take your turn.', '開くと、これまでの動きを見てから自分の番を始められます。'],
    pageOver: ['The game is over', '決着がつきました'], pageOverNote: ['Open to see how it ended.', '開くと、最後の動きを見られます。'],
    watch: ['Watch what happened', 'これまでの動きを見る'], toTurn: ['Skip to my turn', 'すぐに自分の番へ'],
    playing: ['{name} played', '{name}の動き'], skip: ['Skip', 'スキップ'],
    theirTurn: ['This is {name}\u2019s turn', '{name}の番です'], otherNote: ['On this device you play {name}.', 'この端末では{name}を操作しています。'],
    justWatch: ['Just watch', '見るだけ'], playAs: ['Play as {name}', '{name}として遊ぶ'],
    changed: ['The rules were updated after this turn was played, so it may not go exactly as it did.', 'この番のあとにルールが更新されたため、実際の動きと少し違うことがあります。'],
    oldLink: ['This link is from an earlier turn', 'これは前の番のリンクです'],
    oldNote: ['This device has already reached round {n}. Playing on from here would split the game in two.', 'この端末ではラウンド{n}まで進んでいます。ここから続けると、ゲームが2つに分かれてしまいます。'],
    latest: ['Go to the latest turn', '最新の番へ'],
    badLink: ['This link cannot be opened', 'リンクを開けません'],
    badNote: ['Part of it seems to be missing. Copy the whole link, or ask for it to be sent again.', '一部が欠けているようです。リンク全体をコピーするか、もう一度送ってもらってください。'],
    verNote: ['It was made by a different version of the game. Reload the page and open it again. If that does not help, this game cannot be continued.', 'ゲームのバージョンが違います。ページを再読み込みして、もう一度開いてください。それでも開けない場合、このゲームは続けられません。'],
    overTitle: ['The game is over', 'ゲーム終了'], endNote: ['Send this link so the others can see how it ended.', 'このリンクを送ると、ほかの人も決着を見られます。'],

    // menu
    menu: ['Menu', 'メニュー'], music: ['Music', '音楽'], sound: ['Sound effects', '効果音'], speed: ['Computer speed', 'AIの速さ'],
    slow: ['Normal', 'ふつう'], fast: ['Fast', '速い'], on: ['On', 'オン'], offS: ['Off', 'オフ'], quit: ['Back to title', 'タイトルへ'],
    saved: ['Your game is saved on this device.', 'ゲームはこの端末に自動保存されます。'], fit: ['Show whole map', '全体を表示'],

    // help
    h_goal: ['Goal', '目的'],
    h_goal1: ['Destroy every harbor your enemies own. A player whose last harbor falls is out, and everything else they have goes down with it.', '敵の港をすべて破壊すれば勝利です。最後の港を失ったプレイヤーは脱落し、残りの船と建物もすべて失います。'],
    h_climb: ['The climb', '発展の道'],
    h_climb1: ['Each step needs the one before it. Scrap builds oil rigs. Scrap and oil run factories, which make nanites. Nanites and oil run concentrators, which make uranium. Each step unlocks stronger ships.', '一段ずつ積み上げていきます。スクラップで石油リグを建て、スクラップと石油で工場を動かすとナノマシンができます。ナノマシンと石油で濃縮施設を動かすとウランができます。段階が進むほど強い船を造れます。'],
    h_climb2: ['Factories and concentrators do their work when you end your turn, using what you have left. They make 1 a turn at first, 2 after {n} turns of running, then 3. Every hit costs them a level, so guard yours and raid theirs.', '工場と濃縮施設は、ターン終了時に残っている資源を使って動きます。生産量は最初は毎ターン1、{n}ターン動かすと2、さらに続けると3になります。攻撃を受けるたびに1段階下がります。自分の施設は守り、敵の施設を狙いましょう。'],
    h_turn: ['Your turn', '自分の番'],
    h_turn1: ['Resources arrive first and the fleet eats. Then sail, fight and build in any order. Each ship can move and then fire; firing ends its movement. Undo takes back what you did this turn, except once you have found a hidden Manta.', 'まず資源が届き、艦隊がケルプを消費します。その後は移動・攻撃・建設を好きな順に行えます。船は移動してから攻撃でき、攻撃するともう動けません。このターンの操作は元に戻せますが、隠れたマンタを見つけた後は、それより前には戻せません。'],
    h_kelp: ['Kelp feeds the fleet', 'ケルプは艦隊の食料'],
    h_kelp1: ['Every ship eats kelp each turn, big ones more. When you run short, every ship loses 1 hull and none are repaired. It gets worse by 1 for each hungry turn in a row.', '船は毎ターン、ケルプを消費します。大きな船ほど多く食べます。足りなくなると全艦の耐久が1減り、修理もできません。不足が続くと、減る量は毎ターン1ずつ増えます。'],
    h_water: ['Channels, locks and mountains', '水路・水門・山'],
    h_water1: ['Ships sit on the edges between tiles, one to an edge, with room for a Manta underneath. An edge between two land tiles is water only if both its corners are water, which is what opens a channel between islands.', '船はタイルの間の「辺」に1隻ずつ入り、その下にマンタが1隻入れます。陸タイル同士の間の辺は、両端の角がどちらも水のときだけ水になり、島の間に水路ができます。'],
    h_block: ['Enemy ships block your way, except to Mantas. Locks stop everyone but their owner, even Mantas. Mountains stop everything but missiles, and any land stops a torpedo.', '敵の船は通れません（マンタを除く）。水門は、マンタも含めて持ち主の船しか通れません。山はミサイル以外の攻撃をさえぎり、魚雷はどの陸も越えられません。'],
    h_build: ['Structures', '建物'],
    h_build1: ['One building to a tile. Build beside your harbors, or anywhere a Skiff lies alongside. A Skiff can also take your own buildings apart for half their cost, or replace them.', '建物は1タイルに1つ。自分の港の隣か、スキフを横づけした場所に建設できます。スキフがいれば、自分の建物を解体してコストの半分を取り戻したり、別の建物に建て替えたりできます。'],
    h_build2: ['Tap a tower to switch it between automatic and manual, and a factory or concentrator to switch it on or off.', '塔をタップすると自動と手動を、工場や濃縮施設をタップすると稼働と停止を切り替えられます。'],
    h_ships: ['Ships', '船'],
    h_ships1: ['A target that survives fires back if it can reach you; ships do so at half strength. Nobody can fire back at a Manta they had not found.', '生き残った相手は、届く距離なら反撃します。船の反撃は半分の威力です。見つけていないマンタには反撃できません。'],
    h_sub: ['A hidden Manta shows up when it fires, and stays visible until its next turn. Sentinels and other Mantas find it within {n} edges, and harbors within {m}.', '隠れたマンタは攻撃すると姿を現し、次の自分の番まで見えたままになります。センチネルとほかのマンタは{n}辺以内、港は{m}辺以内のマンタを見つけられます。'],
    h_ships2: ['Ships beside your harbor regain {n} hull each turn; structures regain 1. Whoever destroys something salvages about half its cost.', '自分の港に接する船は毎ターン耐久が{n}、建物は1回復します。撃破した側はコストの約半分を回収します。'],
    h_dmg: ['Damage by attacker (rows) and target', 'ダメージ表（行が攻撃側）'],
    h_dmg1: ['The last three columns are harbors, towers and locks, and industry. A Leviathan does this twice a turn.', '右の3列は、港、塔と水門、産業施設です。リヴァイアサンは1ターンに2回攻撃します。'],
    h_keys: ['Controls', '操作'],
    h_keys1: ['Drag to pan, pinch or scroll to zoom. Keys: B build, S ships, N next ship, U undo, E end turn, Esc cancel.', 'ドラッグで地図の移動、ピンチやスクロールで拡大縮小。キー：B 建設、S 造船、N 次の船、U 元に戻す、E ターン終了、Esc 取消。'],
    h_link: ['Playing by link', 'リンクで対戦'],
    h_link1: ['Choose \u201cBy link\u201d to play with people elsewhere. When you end your turn, send the link to the next player. The whole game is inside it, so there is nothing to sign up for.', '「リンクで」を選ぶと、離れた人と遊べます。ターンを終えたら、次の人にリンクを送ってください。ゲームの内容はすべてリンクに入っているので、登録はいりません。'],
    h_link2: ['Always open the newest link. Your unfinished turn is kept on the device you started it on.', 'いつも最新のリンクを開いてください。途中の番は、始めた端末に保存されます。'],
    cost: ['Cost', 'コスト'], hull: ['Hull', '耐久'], move: ['Move', '移動'], rangeH: ['Range', '射程'],
    listSep: [', ', '、'],
  };

  A.WORDS = W;
  A.lang = 'en';
  A.T = function (key, vars) {
    const w = W[key];
    if (!w) throw new Error('no text for ' + key);
    const s = w[A.lang === 'ja' ? 1 : 0];
    return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k]) : s;
  };
})();
