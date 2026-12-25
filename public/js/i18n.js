/* All the words. Every entry is [English, Japanese]; {x} is filled in by T(). */
(function () {
  const A = globalThis.Archi;

  const W = {
    // names
    kelp: ['Kelp', 'ケルプ'], oil: ['Oil', '石油'], iron: ['Iron', '鉄'], uranium: ['Uranium', 'ウラン'],
    skiff: ['Skiff', 'スキフ'], lancer: ['Lancer', 'ランサー'], manta: ['Manta', 'マンタ'],
    bombard: ['Bombard', 'ボンバード'], spectre: ['Spectre', 'スペクター'], leviathan: ['Leviathan', 'リヴァイアサン'],
    port: ['Port', '港'], harvester: ['Harvester', '採取機'], deep: ['Deep harvester', '深層採取機'],
    tower: ['Gun tower', '砲塔'], fort: ['Fort', '要塞'],
    color0: ['Ember', 'エンバー'], color1: ['Sulfur', 'サルファー'], color2: ['Frost', 'フロスト'], color3: ['Bone', 'ボーン'],
    scrap: ['Scrap gun', 'くず鉄銃'], cannon: ['Autocannon', '機関砲'], torpedo: ['Torpedoes', '魚雷'],
    mortar: ['Mortar', '迫撃砲'], rail: ['Railgun', 'レールガン'], reactor: ['Reactor cannon', '原子砲'],

    // one-line descriptions
    d_skiff: ['Fast and cheap. Claims new shores for building.', '速くて安い。新しい岸に乗りつけて建設の足がかりに。'],
    d_lancer: ['Dependable gunboat. Hunts Mantas and Skiffs.', '頼れる砲艇。マンタとスキフに強い。'],
    d_manta: ['Slips under enemy ships and breaks Leviathans. Torpedoes cannot cross land.', '敵船の下をくぐり、リヴァイアサンを沈める。魚雷は陸を越えられない。'],
    d_bombard: ['Wrecks structures. The only ship that can fire over mountains, but it cannot hit anything it touches.', '建物を破壊する。山を越えて撃てる唯一の船。ただし隣接する相手は撃てない。'],
    d_spectre: ['Fast reactor ship. Its railgun outranges towers.', '原子炉を積んだ高速艦。レールガンは砲塔より遠くまで届く。'],
    d_leviathan: ['Slow reactor battleship. Crushes Lancers and ports alike.', '原子炉を積んだ鈍重な戦艦。ランサーも港も打ち砕く。'],
    d_port: ['On coastal land. Launches, repairs and supplies ships. Lose your last one and you are finished.', '海に面した陸に建設。船の建造・修理・補給を担う。最後の港を失うと敗北。'],
    d_harvester: ['On any tile with resources. Brings in everything there except uranium.', '資源のあるタイルに建設。ウラン以外のすべてを採取する。'],
    d_deep: ['Brings in uranium, and 1 extra of everything else on the tile.', 'ウランを採取でき、ほかの資源も1つずつ多く採れる。'],
    d_tower: ['On land. Fires at the nearest enemy ship within {r} edges when you end your turn.', '陸に建設。ターン終了時、{r}辺以内にいる最も近い敵船を攻撃。'],
    d_fort: ['On a corner in the water. Only your own ships can pass through it.', '水路の角に建設。自分の船だけが通り抜けられる。'],

    // tiles
    t_mount: ['Mountain', '山'], t_land: ['Wasteland', '荒れ地'], t_ruin: ['Ruins', '廃墟'], t_sea: ['Open sea', '海'],
    t_each: ['Harvested each turn. Uranium needs a deep harvester.', '毎ターン採取できる量。ウランには深層採取機が必要。'],
    t_eachPlain: ['Harvested each turn.', '毎ターン採取できる量。'],
    t_none: ['Nothing to harvest.', '採れるものはない。'],
    t_mountNote: ['Blocks gunfire. Only a harvester can stand here.', '砲撃をさえぎる。建てられるのは採取機だけ。'],

    // setup
    tagline: ['The sea took everything. Take it back.', '海がすべてを奪った。奪い返せ。'],
    mapSize: ['Map', 'マップ'], small: ['Small', '小'], medium: ['Medium', '中'], large: ['Large', '大'], huge: ['Huge', '特大'],
    players: ['Players', 'プレイヤー'], human: ['Human', '人間'], ai: ['Computer', 'AI'], off: ['Empty', 'なし'],
    level0: ['Calm', 'おだやか'], level1: ['Normal', 'ふつう'], level2: ['Fierce', '手ごわい'],
    level: ['Skill', '強さ'], language: ['Language', '言語'], name: ['Name', '名前'], seat: ['Seat {n}', '席{n}'],
    start: ['Start game', 'ゲーム開始'], resume: ['Continue', 'つづきから'], shuffle: ['New map', '別のマップ'],
    howto: ['How to play', '遊び方'],

    // play
    build: ['Build', '建設'], ships: ['Ships', '造船'], trade: ['Trade', '交換'], upgrade: ['Upgrade', '強化'], refit: ['Upgrade to bring in: {list}', '強化後の採取量：{list}'], next: ['Next ship', '次の船'],
    undo: ['Undo', '元に\u200b戻す'], end: ['End turn', 'ターン\u200b終了'], fire: ['Fire', '攻撃'], close: ['Close', '閉じる'],
    round: ['Round {n}', 'ラウンド{n}'],
    portCount: ['Ports: {n}', '港：{n}'],
    thinking: ['{name} is thinking', '{name}が考え中'],
    yourTurn: ['Your turn, {name}', '{name}の番です'],
    passTo: ['Pass to {name}', '{name}に渡してください'], ready: ['Start my turn', 'ターンを始める'],
    hint: ['Destroy every enemy port. Tap a ship to sail it, or start building.', '敵の港をすべて破壊せよ。船をタップして動かすか、建設を始めよう。'],
    pickSite: ['Tap a marked place to build.', '印のついた場所をタップして建設。'],
    noSite: ['Nowhere to build this. Build beside a port, or bring a ship alongside.', '建設できる場所がありません。港の隣か、船を横づけした場所に建てられます。'],
    pickBerth: ['Tap a marked edge beside a port. New ships can act next turn.', '港に接する印のついた辺をタップ。新しい船は次のターンから動けます。'],
    noBerth: ['No free water beside your ports.', '港のまわりに空いた水路がありません。'],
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
    owner: ['{name}', '{name}'],
    strong: ['Strong against {x}', '{x}に強い'], weak: ['Weak against {x}', '{x}に弱い'], structures: ['structures', '建物'],
    aim: ['{a} attacks {b}', '{a}が{b}を攻撃'], deal: ['Deals {n}', '与ダメージ {n}'], take: ['Takes {n} back', '反撃 {n}'],
    sinks: ['Destroys it', '撃破'], noReply: ['No return fire', '反撃なし'],
    loot: ['Salvage', '回収'],
    lastPort: ['{name} is down to one port', '{name}の港は残り1つ'],
    out: ['{name} is out of the game', '{name}が脱落しました'],
    tradeTitle: ['Trade {n} for 1', '{n}つを1つに交換'], give: ['Give {n}', '{n}つ渡す'], get: ['Get 1', '1つもらう'], tradeGo: ['Trade', '交換する'],
    wins: ['{name} wins!', '{name}の勝利！'], winLast: ['The last port standing, in round {r}', 'ラウンド{r}、最後の港を守り抜いた'],
    sunk: ['Destroyed', '撃破'], lost: ['Lost', '損失'], portsH: ['Ports', '港'], again: ['New game', '新しいゲーム'], look: ['Look at the map', '地図を見る'],

    // games by link
    taking: ['Take turns', '交代のしかた'], oneDevice: ['One device', '1台で'], byLink: ['By link', 'リンクで'],
    linkNote: ['After each turn you send a link to the next player, who can be anywhere. On this device you play {name}.', '自分の番が終わったら、次の人にリンクを送ります。離れていても遊べます。この端末では{name}を操作します。'],
    myLinks: ['Games by link', 'リンクで対戦中'], yours: ['Your turn', 'あなたの番'], remove: ['Remove', '削除'], sure: ['Remove?', '削除する？'],
    sendTo: ['Pass to {name}', '{name}に番を渡す'],
    sendNote: ['Send {name} this link. It shows what happened, then starts their turn.', '{name}にこのリンクを送ってください。開くと、これまでの動きが流れてから番が始まります。'],
    send: ['Send link', 'リンクを送る'], copy: ['Copy link', 'リンクをコピー'], copied: ['Copied', 'コピーしました'],
    waiting: ['Waiting for {name}', '{name}の番を待っています'],
    linkText: ['archipeligo: your turn, {name}', 'archipeligo：{name}の番です'], linkOver: ['archipeligo: see how it ended', 'archipeligo：決着がつきました'],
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
    h_goal1: ['Destroy every port your enemies own. A player whose last port falls is out, and everything else they have goes down with it.', '敵の港をすべて破壊すれば勝利です。最後の港を失ったプレイヤーは脱落し、残りの船と建物もすべて失います。'],
    h_turn: ['Your turn', '自分の番'],
    h_turn1: ['Resources arrive first and the fleet eats. Then sail, fight, build and trade in any order. Each ship can move and then fire once; firing ends its turn. Undo takes back anything you did this turn.', 'まず資源が届き、艦隊がケルプを消費します。その後は移動・攻撃・建設・交換を好きな順に行えます。船は移動してから1回攻撃でき、攻撃するとその船の行動は終わりです。このターンの操作はすべて元に戻せます。'],
    h_kelp: ['Kelp feeds the fleet', 'ケルプは艦隊の食料'],
    h_kelp1: ['Every ship eats kelp each turn. When you run short, every ship loses 1 hull and none are repaired. It gets worse by 1 for each hungry turn in a row.', '船は毎ターン、ケルプを消費します。足りなくなると全艦の耐久が1減り、修理もできません。不足が続くと、減る量は毎ターン1ずつ増えます。'],
    h_res: ['Resources', '資源'],
    h_res1: ['Count the objects on a tile to see how much it gives each turn. Kelp and uranium lie in the sea, iron on land, and oil in both. Nothing ever runs out. Trade swaps {n} kelp, oil or iron for 1 of another; uranium has to be harvested.', 'タイルに描かれた物の数が、毎ターンの採取量です。ケルプとウランは海、鉄は陸、石油は両方にあります。資源は尽きません。ケルプ・石油・鉄は{n}つを別の1つに交換できますが、ウランは採取するしかありません。'],
    h_water: ['Channels, forts and mountains', '水路・要塞・山'],
    h_water1: ['Ships sit on the edges between tiles, one to an edge. An edge between two land tiles is water only if both its corners are water, which is what opens a channel between islands.', '船はタイルの間の「辺」に1隻ずつ入ります。陸タイル同士の間の辺は、両端の角がどちらも水のときだけ水になり、島の間に水路ができます。'],
    h_block: ['Enemy ships block your way, except to Mantas. Forts block everyone but their owner. Mountains stop all gunfire except a Bombard\u2019s mortar, and any land stops a torpedo.', '敵の船は通れません（マンタを除く）。要塞は持ち主の船しか通れません。山はボンバードの迫撃砲を除くすべての砲撃をさえぎり、魚雷はどの陸も越えられません。'],
    h_build: ['Structures', '建物'],
    h_build1: ['One building to a tile. You can build beside your ports, or wherever one of your ships touches the tile or corner.', '建物は1タイルに1つ。自分の港の隣か、自分の船が触れているタイルや角に建設できます。'],
    h_ships: ['Ships', '船'],
    h_ships1: ['Lancer beats Manta, Manta beats Leviathan, Leviathan beats Lancer. A target that survives fires back if it can reach you; ships do so at half strength.', 'ランサーはマンタに、マンタはリヴァイアサンに、リヴァイアサンはランサーに強い。生き残った相手は、届く距離なら反撃します。船の反撃は半分の威力です。'],
    h_ships2: ['Ships beside your port regain 2 hull each turn; structures regain 1. Whoever destroys something salvages about half its cost.', '自分の港に接する船は毎ターン耐久が2、建物は1回復します。撃破した側はコストの約半分を回収します。'],
    h_dmg: ['Damage by attacker (rows) and target', 'ダメージ表（行が攻撃側）'],
    h_link: ['Playing by link', 'リンクで対戦'],
    h_link1: ['Choose \u201cBy link\u201d to play with people elsewhere. When you end your turn, send the link to the next player. The whole game is inside it, so there is nothing to sign up for.', '「リンクで」を選ぶと、離れた人と遊べます。ターンを終えたら、次の人にリンクを送ってください。ゲームの内容はすべてリンクに入っているので、登録はいりません。'],
    h_link2: ['Always open the newest link. Your unfinished turn is kept on the device you started it on.', 'いつも最新のリンクを開いてください。途中の番は、始めた端末に保存されます。'],
    h_keys: ['Controls', '操作'],
    h_keys1: ['Drag to pan, pinch or scroll to zoom. Keys: B build, S ships, T trade, N next ship, U undo, E end turn, Esc cancel.', 'ドラッグで地図の移動、ピンチやスクロールで拡大縮小。キー：B 建設、S 造船、T 交換、N 次の船、U 元に戻す、E ターン終了、Esc 取消。'],
    cost: ['Cost', 'コスト'], hull: ['Hull', '耐久'], move: ['Move', '移動'], rangeH: ['Range', '射程'], struct: ['Structure', '建物'],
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
