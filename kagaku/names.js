// 化学テスト対策: 名前ドリルの中身(data.js の後に読む)。
// 化合物ごとに「名前の作り方」(how: 手順)と種類(cat)を付ける。有機の練習用の式も足す。
(() => {
  const K = window.KAGAKU;
  const { COMPOUNDS, CMP } = K;

  // 種類
  K.NAME_CATS = [
    { id: 'nibun', label: '酸化物・二元化合物' },
    { id: 'san', label: '酸(オキソ酸)' },
    { id: 'en', label: '塩・塩基・水和物' },
    { id: 'ion', label: 'イオン' },
    { id: 'sakutai', label: '錯体' },
    { id: 'yuki', label: '有機' },
  ];

  // 名前の作り方の全体の流れ(ドリルの上に出す)
  K.NAME_GUIDE = `
    <p><b>手順0: まず「何の仲間か」を見分ける</b></p>
    <table class="tbl"><tr><th>見た目</th><th>仲間</th><th>作り方</th></tr>
    <tr><td>[ ] がある</td><td>錯体</td><td>⑤へ</td></tr>
    <tr><td>H で始まり O を含む(HClO₃ など)</td><td>オキソ酸</td><td>③へ</td></tr>
    <tr><td>C・H が中心(CH₃… など)</td><td>有機</td><td>⑥へ</td></tr>
    <tr><td>多原子イオン(SO₄・NO₃・CO₃・OH・CN…)を含む</td><td>塩・塩基</td><td>④へ</td></tr>
    <tr><td>元素2種類だけ</td><td>二元化合物</td><td>①②へ</td></tr></table>
    <p><b>① 金属+非金属</b>(NaCl・Fe₂O₃): 日本語は<b>後ろから</b>「〜化」+金属。英語は<b>前から</b> 金属+〜ide。<br>
    → Fe・Cu・Sn・Hg・Mn・Cr・Ti など<b>何通りかのイオンになる金属</b>は、全体が0になるように<b>酸化数を計算</b>して(ローマ数字)を付ける(O=−2、Cl=−1、OH=−1)。</p>
    <p><b>② 非金属+非金属</b>(CO・N₂O₄・SF₆): 数を<b>倍数接頭語</b>で言う(一 mono・二 di・三 tri・四 tetra・五 penta・六 hexa)。最初の元素の「一」は言わない(carbon monoxide)。<br>
    並び順は B, Si, C, As, P, N, H, Se, S, O, I, Br, Cl, F(後ろほど陰性 → 「〜化」になる)。</p>
    <p><b>③ オキソ酸</b>: 基準の「〜酸(-ic acid)」を覚え、O が<b>1つ多い=過〜酸(per-ic)</b>、<b>1つ少ない=亜〜酸(-ous)</b>、<b>2つ少ない=次亜〜酸(hypo-ous)</b>。<br>基準: HClO₃ 塩素酸・H₂SO₄ 硫酸・HNO₃ 硝酸・H₃PO₄ リン酸・H₂CO₃ 炭酸・H₃BO₃ ホウ酸</p>
    <p><b>④ 塩・塩基</b>: 陰イオンの名前+陽イオンの名前(硫酸ナトリウム)。英語は陽イオン → 陰イオン(-ate・-ite・-ide)。<br>
    H が残る(酸性塩)→「〜水素」・陽イオンの数も言う(リン酸水素<b>二</b>カリウム)。OH が残る(塩基性塩)→ 陰性成分を英語の<b>アルファベット順</b>に並べ、数も言う(炭酸<b>二</b>水酸化<b>二</b>銅)。</p>
    <p><b>⑤ 錯体</b>: (1) [ ] の外のイオンから<b>錯イオンの電荷</b>を出す → (2) 配位子の電荷を引いて<b>中心金属の酸化数</b> → (3) 配位子を<b>名前のアルファベット順</b>に、数(ジ・トリ・テトラ・ペンタ・ヘキサ)を付けて並べる → (4) 中心金属(酸化数) → (5) 錯イオンが<b>陰イオンなら「〜酸」(-ate)</b>、陽イオンなら後ろに「塩化物・硫酸塩」など。</p>
    <p><b>⑥ 有機</b>: (1) 一番長い炭素の鎖(C1 メタン〜C10 デカン) → (2) 結合(アン/エン/イン) → (3) 官能基の語尾(-オール・-アール・-オン・-酸) → (4) 枝を接頭語・<b>番号が小さくなる向き</b>・<b>アルファベット順</b>。日本語は<b>英語名をローマ字読み</b>。</p>`;

  const H = {
    // ---- 酸化物・二元化合物 ----
    CO: ['nibun', ['C と O → 非金属どうし → 数を言う', '前の C = 炭素 carbon(1個なので数は言わない)', '後ろの O = 1個 → 一酸化 monoxide', '→ <b>一酸化炭素</b> carbon monoxide']],
    CO2: ['nibun', ['非金属どうし → 数を言う', 'O が2個 → 二酸化 dioxide', '→ <b>二酸化炭素</b> carbon dioxide']],
    Na2O: ['nibun', ['Na(金属)+O → 日本語は後ろの O から「酸化」', 'Na は +1 にしかならない → 数も(ローマ数字)も付けない', '→ <b>酸化ナトリウム</b> sodium oxide']],
    Fe2O3: ['nibun', ['Fe は +2 にも +3 にもなる → 酸化数を計算', 'O: −2 × 3 = −6 → Fe 2個で +6 → Fe 1個は <b>+3</b>', '→ <b>酸化鉄(III)</b> iron(III) oxide', '数で言う方式: Fe 2個・O 3個 → <b>三酸化二鉄</b> diiron trioxide']],
    FeO: ['nibun', ['O: −2 → Fe は <b>+2</b>', '→ <b>酸化鉄(II)</b> iron(II) oxide(数で言うと 一酸化鉄)']],
    Fe3O4: ['nibun', ['O: −2 × 4 = −8 を Fe 3個で分ける → Fe²⁺ 1個 + Fe³⁺ 2個(2+3+3=8)', '数で言う方式: Fe 3個・O 4個 → <b>四酸化三鉄</b> triiron tetraoxide', '酸化数で言うと 酸化鉄(II,III)']],
    Cu2O: ['nibun', ['O: −2 → Cu 2個で +2 → Cu 1個は <b>+1</b>', '→ <b>酸化銅(I)</b> copper(I) oxide(数で言うと 酸化二銅)']],
    CuO: ['nibun', ['O: −2 → Cu は <b>+2</b>', '→ <b>酸化銅(II)</b> copper(II) oxide']],
    MnO2: ['nibun', ['O: −2 × 2 = −4 → Mn は <b>+4</b>', '→ <b>酸化マンガン(IV)</b> manganese(IV) oxide', '数で言うと <b>二酸化マンガン</b> manganese dioxide']],
    Cr2O3: ['nibun', ['O: −2 × 3 = −6 → Cr 2個で +6 → <b>+3</b>', '→ <b>酸化クロム(III)</b> chromium(III) oxide(数で言うと 三酸化二クロム)']],
    N2O: ['nibun', ['非金属どうし → 数を言う', 'N 2個 → 二窒素 dinitrogen、O 1個 → 一酸化 monoxide(「一」は省いてもよい)', '→ <b>一酸化二窒素 / 酸化二窒素</b> dinitrogen monoxide / dinitrogen oxide', '慣用名: 亜酸化窒素 nitrous oxide(笑気ガス)']],
    NO: ['nibun', ['N 1個・O 1個', '→ <b>一酸化窒素</b> nitrogen monoxide']],
    NO2: ['nibun', ['N 1個・O 2個', '→ <b>二酸化窒素</b> nitrogen dioxide']],
    N2O4: ['nibun', ['N 2個 → 二窒素、O 4個 → 四酸化 tetraoxide', '→ <b>四酸化二窒素</b> dinitrogen tetraoxide(資料の「二酸化二窒素」は誤植)']],
    P2O5: ['nibun', ['P 2個 → 二リン diphosphorus、O 5個 → 五酸化 pentaoxide', '→ <b>五酸化二リン</b> diphosphorus pentaoxide']],
    SO3: ['nibun', ['S 1個・O 3個 → 三酸化 trioxide', '→ <b>三酸化硫黄</b> sulfur trioxide']],
    SF6: ['nibun', ['順番 S → F(F が一番陰性なので後ろ)', 'F 6個 → 六フッ化 hexafluoride', '→ <b>六フッ化硫黄</b> sulfur hexafluoride']],
    S2Cl2: ['nibun', ['順番 S → Cl(Cl の方が陰性)', 'S 2個 → 二硫黄 disulfur、Cl 2個 → 二塩化 dichloride', '→ <b>二塩化二硫黄</b> disulfur dichloride']],
    OF2: ['nibun', ['順番 O → F(F は O より陰性)なので式は OF₂', '日本語は陰性の F から: F 2個 → 二フッ化', '→ <b>二フッ化酸素</b> oxygen difluoride(「酸化フッ素」ではない)']],
    O3: ['nibun', ['O だけ(単体) → 数を言う', 'O 3個 → 三酸素 trioxygen', '慣用名: <b>オゾン</b> ozone']],
    SiC: ['nibun', ['順番 Si → C(Si の方が前) → C が「〜化」になる', 'C → 炭化 carbide', '→ <b>炭化ケイ素</b> silicon carbide']],
    TiCl4: ['nibun', ['Cl: −1 × 4 = −4 → Ti は <b>+4</b>', '→ <b>塩化チタン(IV)</b> titanium(IV) chloride', '数で言うと <b>四塩化チタン</b> titanium tetrachloride']],
    ICl: ['nibun', ['ハロゲンどうし。順番 I → Br → Cl → F なので Cl が後ろ(陰性)', 'Cl 1個 → 一塩化 monochloride', '→ <b>一塩化ヨウ素 / 塩化ヨウ素</b> iodine monochloride']],
    H2S: ['nibun', ['順番 H → S → S が後ろ「硫化」sulfide', '水素の数は言わない(慣用)', '→ <b>硫化水素</b> hydrogen sulfide']],
    NaCl: ['nibun', ['後ろの Cl → 塩化 chloride、Na は +1 だけ', '→ <b>塩化ナトリウム</b> sodium chloride']],
    KCl: ['nibun', ['後ろの Cl → 塩化 chloride', '→ <b>塩化カリウム</b> potassium chloride']],
    SnCl2: ['nibun', ['Sn は +2 と +4 → Cl: −1 × 2 → <b>+2</b>', '→ <b>塩化スズ(II)</b> tin(II) chloride']],
    SnCl4: ['nibun', ['Cl: −1 × 4 → Sn は <b>+4</b>', '→ <b>塩化スズ(IV)</b> tin(IV) chloride(数で言うと 四塩化スズ)']],
    FeCl2: ['nibun', ['Cl: −1 × 2 → Fe は <b>+2</b>', '→ <b>塩化鉄(II)</b> iron(II) chloride(二塩化鉄)']],
    FeCl3: ['nibun', ['Cl: −1 × 3 → Fe は <b>+3</b>', '→ <b>塩化鉄(III)</b> iron(III) chloride(三塩化鉄も可)']],
    Hg2I2: ['nibun', ['I: −1 × 2 = −2 → Hg 2個で +2 → 1個は <b>+1</b>(Hg₂²⁺ という2個セット)', '後ろの I → ヨウ化 iodide', '→ <b>ヨウ化水銀(I)</b> mercury(I) iodide']],
    NaN3: ['nibun', ['N₃⁻ = アジ化物イオン azide(N が3個で −1)', '→ <b>アジ化ナトリウム</b> sodium azide', '数で言う方式: N 3個 → 三窒化 → <b>三窒化ナトリウム</b> sodium trinitride']],
    KMgF3: ['nibun', ['陽性の成分が2つ(K と Mg)、陰性は F 3個 → フッ化', '英語は陽性の成分を名前のアルファベット順(magnesium → potassium)', '→ <b>フッ化マグネシウムカリウム</b> magnesium potassium fluoride(potassium magnesium fluoride とも)']],
    PBr2Cl: ['nibun', ['陰性の成分が2つ(Br と Cl) → 英語のアルファベット順 bromide → chloride', 'Br 2個 → 二臭化 dibromide、Cl 1個 → 塩化 chloride', '日本語も英語の順に: <b>二臭化塩化リン</b> phosphorus dibromide chloride']],
    SbCl2F: ['nibun', ['陰性: Cl 2個・F 1個 → アルファベット順 chloride → fluoride', '酸化数: −1 × 3 → Sb は <b>+3</b>', '→ <b>二塩化フッ化アンチモン(III)</b> antimony(III) dichloride fluoride']],
    KCN: ['en', ['CN⁻ = シアン化物イオン cyanide(-ide なので「〜化」)', '→ <b>シアン化カリウム</b> potassium cyanide(毒物)']],
    // ---- 酸 ----
    HClO3: ['san', ['塩素のオキソ酸の基準 = <b>塩素酸</b> chloric acid(O 3個)', '→ <b>塩素酸</b> chloric acid']],
    HClO4: ['san', ['基準 HClO₃ より O が<b>1つ多い</b> → 過〜酸 per-ic', '→ <b>過塩素酸</b> perchloric acid']],
    HClO2: ['san', ['基準 HClO₃ より O が<b>1つ少ない</b> → 亜〜酸 -ous', '→ <b>亜塩素酸</b> chlorous acid']],
    HClO: ['san', ['基準 HClO₃ より O が<b>2つ少ない</b> → 次亜〜酸 hypo-ous', '→ <b>次亜塩素酸</b> hypochlorous acid']],
    H2SO4: ['san', ['硫黄のオキソ酸の基準', '→ <b>硫酸</b> sulfuric acid']],
    H2SO3: ['san', ['基準 H₂SO₄ より O が1つ少ない → 亜〜酸', '→ <b>亜硫酸</b> sulfurous acid']],
    HNO3: ['san', ['窒素のオキソ酸の基準', '→ <b>硝酸</b> nitric acid']],
    HNO2: ['san', ['基準 HNO₃ より O が1つ少ない → 亜〜酸', '→ <b>亜硝酸</b> nitrous acid']],
    H3PO4: ['san', ['リンのオキソ酸の基準。P(=O)(OH)₃ → H⁺ が3つ外れる(3価)', '→ <b>リン酸</b> phosphoric acid']],
    H3PO3: ['san', ['基準 H₃PO₄ より O が1つ少ない → 亜〜酸', '形は HP(=O)(OH)₂ → P に直接つく H は外れないので<b>2価</b>', '→ <b>亜リン酸</b> phosphorous acid(新しい名前: ホスホン酸 phosphonic acid)']],
    H3BO3: ['san', ['ホウ素のオキソ酸の基準', '→ <b>ホウ酸</b> boric acid']],
    // ---- 塩・塩基・水和物 ----
    KOH: ['en', ['OH⁻ = 水酸化物イオン hydroxide → 「水酸化」', '→ <b>水酸化カリウム</b> potassium hydroxide']],
    NaOH: ['en', ['OH⁻ → 水酸化 hydroxide', '→ <b>水酸化ナトリウム</b> sodium hydroxide']],
    'Ca(OH)2': ['en', ['OH⁻ 2個。Ca は +2 だけなので数は言わない', '→ <b>水酸化カルシウム</b> calcium hydroxide']],
    'Fe(OH)3': ['en', ['OH⁻: −1 × 3 → Fe は <b>+3</b>', '→ <b>水酸化鉄(III)</b> iron(III) hydroxide']],
    CuOH: ['en', ['OH⁻: −1 → Cu は <b>+1</b>', '→ <b>水酸化銅(I)</b> copper(I) hydroxide']],
    NH3: ['en', ['塩基だが OH を持たない(水と反応して OH⁻ を出す)', '→ <b>アンモニア</b> ammonia(慣用名がそのまま使われる)']],
    Na2SO4: ['en', ['SO₄²⁻ = 硫酸イオン sulfate', '酸の H も OH も残っていない → 中性塩(正塩)。Na の数は言わない', '→ <b>硫酸ナトリウム</b> sodium sulfate']],
    NaHSO4: ['en', ['HSO₄⁻ = 硫酸水素イオン hydrogensulfate(H が残る → 酸性塩)', '→ <b>硫酸水素ナトリウム</b> sodium hydrogensulfate']],
    K2HPO4: ['en', ['HPO₄²⁻ = リン酸水素イオン hydrogenphosphate(H が1つ残る → 酸性塩)', '酸性塩は陽イオンの数も言う: K 2個 → 二カリウム dipotassium', '→ <b>リン酸水素二カリウム</b> dipotassium hydrogenphosphate']],
    KH2PO4: ['en', ['H₂PO₄⁻ = リン酸<b>二</b>水素イオン dihydrogenphosphate(H が2つ残る → 酸性塩)', 'K は1個', '→ <b>リン酸二水素カリウム</b> potassium dihydrogenphosphate']],
    '(NH4)Na2PO4': ['en', ['PO₄³⁻ = リン酸イオン phosphate', '陽イオンが2種類: NH₄⁺ アンモニウム ammonium と Na⁺ 2個 → 英語のアルファベット順 ammonium → sodium', '→ <b>リン酸アンモニウム二ナトリウム</b> ammonium disodium phosphate']],
    NaHCO3: ['en', ['HCO₃⁻ = 炭酸水素イオン hydrogencarbonate(酸性塩)', '→ <b>炭酸水素ナトリウム</b> sodium hydrogencarbonate(慣用: 重曹、bicarbonate)']],
    CaCO3: ['en', ['CO₃²⁻ = 炭酸イオン carbonate', '→ <b>炭酸カルシウム</b> calcium carbonate']],
    AgNO3: ['en', ['NO₃⁻ = 硝酸イオン nitrate。Ag は +1 だけ', '→ <b>硝酸銀</b> silver nitrate']],
    KSCN: ['en', ['SCN⁻ = チオシアン酸イオン thiocyanate(チオ = O を S にかえたもの)', '→ <b>チオシアン酸カリウム</b> potassium thiocyanate']],
    NaOCl: ['en', ['OCl⁻(ClO⁻) = 次亜塩素酸イオン hypochlorite(HClO の H が取れたもの)', '→ <b>次亜塩素酸ナトリウム</b> sodium hypochlorite']],
    'MgCl(OH)': ['en', ['陰性の成分が2つ: Cl⁻ と OH⁻ → 英語のアルファベット順 chloride → hydroxide', 'OH が残る → 塩基性塩', '→ <b>塩化水酸化マグネシウム</b> magnesium chloride hydroxide']],
    'Cu2CO3(OH)2': ['en', ['陰性: CO₃²⁻(−2)+ OH⁻ 2個(−2)= −4 → Cu 2個で +4 → Cu は <b>+2</b>', '陰性はアルファベット順 carbonate → hydroxide。数も言う: OH 2個 → 二水酸化、Cu 2個 → 二銅', '→ <b>炭酸二水酸化二銅</b> dicopper carbonate dihydroxide', '酸化数で言う方式: 炭酸水酸化銅(II)。慣用: 塩基性炭酸銅・緑青']],
    'Cu2Cl(OH)3': ['en', ['陰性: Cl⁻(−1)+ OH⁻ 3個(−3)= −4 → Cu 2個で +4 → Cu は +2', 'アルファベット順 chloride → hydroxide。OH 3個 → 三水酸化、Cu 2個 → 二銅', '→ <b>塩化三水酸化二銅</b> dicopper chloride trihydroxide']],
    'LiCl·H2O': ['en', ['「·H₂O」= 水和物 hydrate。水 1個 → 一水和物 monohydrate', 'LiCl = 塩化リチウム', '→ <b>塩化リチウム一水和物</b> lithium chloride monohydrate']],
    // ---- イオン ----
    'F^-': ['ion', ['単原子の陰イオン → -ide → 「〜化物イオン」', '→ <b>フッ化物イオン</b> fluoride ion(「フッ素イオン」は×)']],
    'O2^2-': ['ion', ['O が2個で −2 → 過酸化物イオン peroxide', '→ <b>過酸化物イオン</b> peroxide ion(数で言うと 二酸化物(2−)イオン dioxide(2−))']],
    // ---- 錯体 ----
    '[Co(NH3)6]Cl3': ['sakutai', ['外の Cl⁻ 3個 → 錯イオンは <b>+3</b>', 'NH₃ は電荷なし → Co は <b>+3</b>', '配位子: NH₃ = アンミン ammine が 6個 → ヘキサアンミン', '錯イオンが陽イオン → 後ろに「塩化物」', '→ <b>ヘキサアンミンコバルト(III)塩化物</b> hexaamminecobalt(III) chloride']],
    'Fe(CO)5': ['sakutai', ['外にイオンなし・CO は電荷なし → Fe は <b>0</b>', 'CO = カルボニル carbonyl が 5個 → ペンタカルボニル', '→ <b>ペンタカルボニル鉄(0)</b> pentacarbonyliron(0)']],
    'K3[Fe(CN)6]': ['sakutai', ['外の K⁺ 3個 → 錯イオンは <b>−3</b>', 'CN⁻ 6個で −6 → Fe は −3 + 6 = <b>+3</b>', '配位子: CN⁻ = シアニド cyanido(旧: シアノ)が 6個 → ヘキサシアニド', '錯イオンが<b>陰イオン</b> → 「鉄<b>酸</b>」ferr<b>ate</b>', '→ <b>ヘキサシアニド鉄(III)酸カリウム</b> potassium hexacyanidoferrate(III)(赤血塩)']],
    'K4[Fe(CN)6]': ['sakutai', ['外の K⁺ 4個 → 錯イオンは <b>−4</b>', 'CN⁻ 6個で −6 → Fe は <b>+2</b>', '陰イオンの錯体 → 鉄酸 ferrate', '→ <b>ヘキサシアニド鉄(II)酸カリウム</b> potassium hexacyanidoferrate(II)(黄血塩)', '電荷で: ヘキサシアニド鉄酸(4−)カリウム/倍数で: ヘキサシアニド鉄酸四カリウム']],
    'K2[PdCl4]': ['sakutai', ['外の K⁺ 2個 → 錯イオンは <b>−2</b>', 'Cl⁻ 4個で −4 → Pd は <b>+2</b>', 'Cl⁻ = クロリド chlorido(旧: クロロ)が 4個 → テトラクロリド', '陰イオン → パラジウム酸 palladate', '→ <b>テトラクロリドパラジウム(II)酸カリウム</b> potassium tetrachloridopalladate(II)']],
    '[Cr(H2O)6]^3+': ['sakutai', ['全体 +3、H₂O は電荷なし → Cr は <b>+3</b>', 'H₂O = アクア aqua が 6個 → ヘキサアクア', '→ <b>ヘキサアクアクロム(III)イオン</b> hexaaquachromium(III) ion']],
    '[Cr(H2O)6]Cl3': ['sakutai', ['外の Cl⁻ 3個 → 錯イオン +3 → Cr は <b>+3</b>', 'ヘキサアクアクロム(III) + 陰イオンの「塩化物」', '→ <b>ヘキサアクアクロム(III)塩化物</b> hexaaquachromium(III) chloride']],
    NaPF6: ['sakutai', ['Na⁺ 1個 → [PF₆] は <b>−1</b>', 'F⁻ 6個で −6 → P は <b>+5</b>', 'F⁻ = フルオリド fluorido(旧: フルオロ)6個 → ヘキサフルオリド', '陰イオン → リン酸 phosphate', '→ <b>ヘキサフルオリドリン(V)酸ナトリウム</b> sodium hexafluoridophosphate(V)']],
    NaPCl6: ['sakutai', ['Na⁺ 1個 → [PCl₆] は <b>−1</b>', 'Cl⁻ 6個で −6 → P は <b>+5</b>', 'クロリド(授業の読み: クロロ)6個 → ヘキサクロリド、陰イオン → リン酸', '→ <b>ヘキサクロリドリン(V)酸ナトリウム</b>(ヘキサクロロリン酸ナトリウム)']],
    '[Co(NH3)5N3]SO4': ['sakutai', ['外の SO₄²⁻ → 錯イオンは <b>+2</b>', 'N₃⁻(アジド)−1、NH₃ は0 → Co は +2 + 1 = <b>+3</b>', '配位子を名前のアルファベット順: <b>a-m</b>mine → <b>a-z</b>ido(2文字目 m < z)', 'ペンタアンミン + アジド + コバルト(III) + 硫酸塩', '→ <b>ペンタアンミンアジドコバルト(III)硫酸塩</b> pentaammineazidocobalt(III) sulfate']],
    '[CoCl(NH3)5]Cl2': ['sakutai', ['外の Cl⁻ 2個 → 錯イオンは <b>+2</b>', '中の Cl⁻ −1、NH₃ は0 → Co は <b>+3</b>', 'アルファベット順: ammine → chlorido(ペンタは無視)', '→ <b>ペンタアンミンクロリドコバルト(III)塩化物</b> pentaamminechloridocobalt(III) chloride', '電荷で書く方式: ペンタアンミンクロリドコバルト(2+)塩化物']],
    '[CoCl(NH3)5]SO4': ['sakutai', ['外の SO₄²⁻ → 錯イオンは <b>+2</b> → Co は <b>+3</b>', '→ <b>ペンタアンミンクロリドコバルト(III)硫酸塩</b> pentaamminechloridocobalt(III) sulfate']],
    '[Pt(py)4][PtCl4]': ['sakutai', ['陽イオン [Pt(py)₄]²⁺ と陰イオン [PtCl₄]²⁻ の組み合わせ', '陽イオン: py(ピリジン)は電荷なし → Pt は +2。py のように名前が長い配位子は 4個 = <b>テトラキス(…)</b>', '陰イオン: Cl⁻ 4個で −4 → Pt は +2 → テトラクロリド白金(II)酸 platinate', '→ <b>テトラキス(ピリジン)白金(II)テトラクロリド白金(II)酸塩</b>']],
    'K2[Ni(CN)4]': ['sakutai', ['外の K⁺ 2個 → 錯イオンは <b>−2</b>', 'CN⁻ 4個で −4 → Ni は <b>+2</b>', 'テトラシアニド + 陰イオンなので ニッケル酸 nickelate', '→ <b>テトラシアニドニッケル(II)酸カリウム</b> potassium tetracyanidonickelate(II)']],
    'K[Au(OH)4]': ['sakutai', ['外の K⁺ 1個 → 錯イオンは <b>−1</b>', 'OH⁻ 4個で −4 → Au は <b>+3</b>', 'OH⁻ = ヒドロキシド hydroxido(旧: ヒドロキソ)4個 → テトラヒドロキシド', '陰イオン → 金酸 <b>aurate</b>(ラテン語 aurum)', '→ <b>テトラヒドロキシド金(III)酸カリウム</b> potassium tetrahydroxidoaurate(III)']],
    'Li[AlH4]': ['sakutai', ['外の Li⁺ 1個 → 錯イオンは <b>−1</b>', 'H⁻(ヒドリド hydrido)4個で −4 → Al は <b>+3</b>', '陰イオン → アルミン酸 aluminate', '→ <b>テトラヒドリドアルミン酸リチウム</b> lithium tetrahydridoaluminate(III)(水素化アルミニウムリチウム)']],
    '[Fe(bpy)3]Cl2': ['sakutai', ['外の Cl⁻ 2個 → 錯イオンは <b>+2</b>', 'bpy(2,2\'-ビピリジン)は電荷なし → Fe は <b>+2</b>', '名前に数字が入る配位子は 3個 = <b>トリス(…)</b>', '→ <b>トリス(2,2\'-ビピリジン)鉄(II)塩化物</b> tris(2,2\'-bipyridine)iron(II) chloride']],
    '[Co(H2O)2(NH3)4]Cl3': ['sakutai', ['外の Cl⁻ 3個 → 錯イオン +3。H₂O・NH₃ は電荷なし → Co は <b>+3</b>', '配位子を名前のアルファベット順: a<b>m</b>mine → a<b>q</b>ua(2文字目 m < q)。テトラ・ジは無視して並べる', 'NH₃ 4個 → テトラアンミン、H₂O 2個 → ジアクア', '→ <b>テトラアンミンジアクアコバルト(III)塩化物</b> tetraamminediaquacobalt(III) chloride']],
    '[Co(en)3]2(SO4)3': ['sakutai', ['SO₄²⁻ 3個で −6 を錯イオン 2個で分ける → 1個 <b>+3</b>', 'en(エタン-1,2-ジアミン)は電荷なし → Co は <b>+3</b>', '名前に数字が入る配位子 3個 → トリス(…)', '→ <b>トリス(エタン-1,2-ジアミン)コバルト(III)硫酸塩</b> tris(ethane-1,2-diamine)cobalt(III) sulfate']],
    'Na3[Co(NO2)6]': ['sakutai', ['外の Na⁺ 3個 → 錯イオンは <b>−3</b>', 'NO₂⁻ 6個で −6 → Co は <b>+3</b>', 'NO₂⁻ = ニトリト nitrito(授業の読み: ニトロ)6個 → ヘキサニトリト', '陰イオン → コバルト酸 cobaltate', '→ <b>ヘキサニトリトコバルト(III)酸ナトリウム</b>(ヘキサニトロコバルト(III)酸ナトリウム)']],
    '[Cu(NH3)4](NO3)2': ['sakutai', ['外の NO₃⁻ 2個 → 錯イオンは <b>+2</b> → Cu は <b>+2</b>', 'NH₃ 4個 → テトラアンミン、外の陰イオンは「硝酸塩」nitrate', '→ <b>テトラアンミン銅(II)硝酸塩</b> tetraamminecopper(II) nitrate']],
    '[Cu(NH3)4]^2+': ['sakutai', ['全体 +2、NH₃ は電荷なし → Cu は <b>+2</b>', '→ <b>テトラアンミン銅(II)イオン</b> tetraamminecopper(II) ion(深青色)']],
    '[PtBrCl(NH3)2]': ['sakutai', ['外にイオンなし(電荷0の錯体)。Br⁻ −1・Cl⁻ −1 → Pt は <b>+2</b>', '名前のアルファベット順: <b>a</b>mmine → <b>b</b>romido → <b>c</b>hlorido', 'NH₃ 2個 → ジアンミン', '→ <b>ジアンミンブロミドクロリド白金(II)</b> diamminebromidochloridoplatinum(II)']],
    // ---- 有機 ----
    CH3OH: ['yuki', ['C 1個 → メタン methane', '−OH → 語尾 -オール(-ol)。e を取って ol', '→ <b>メタノール</b> methanol']],
    HCHO: ['yuki', ['C 1個 → メタン', '−CHO(アルデヒド)→ 語尾 -アール(-al)', '→ <b>メタナール</b> methanal(慣用: ホルムアルデヒド formaldehyde)']],
    CH3COCH3: ['yuki', ['C 3個 → プロパン propane', 'C=O(ケトン)→ 語尾 -オン(-one)、真ん中の 2番の C', '→ <b>2-プロパノン</b> propan-2-one(プロパノン。慣用: アセトン acetone)']],
    HCOOC2H5: ['yuki', ['エステル = 酸の部分 + アルコールの部分', '酸 HCOOH = メタン酸(ギ酸)、アルコールの部分 C₂H₅ = エチル', '英語は ethyl methanoate → 日本語は「酸 + アルキル」の順', '→ <b>メタン酸エチル</b>(慣用: ギ酸エチル ethyl formate)']],
    CH3OC2H5: ['yuki', ['エーテル(C−O−C)', '置換命名法: 長い方 C₂H₅ を主鎖(エタン)、CH₃O− = メトキシ → <b>メトキシエタン</b> methoxyethane', '基官能命名法: 基をアルファベット順(ethyl → methyl)+エーテル → <b>エチルメチルエーテル</b>']],
    'CH2=CHCH2CH=CHCH3': ['yuki', ['C 6個 → ヘキサン hexane', '二重結合 2つ → -ジエン(hexa + diene、a を足す)', '番号: 左から 1,4/右から 2,5 → 小さい 1,4', '→ <b>1,4-ヘキサジエン</b> hexa-1,4-diene']],
    'CH≡CCH=CHCH3': ['yuki', ['C 5個 → ペンタン', '二重と三重 → -エンイン', '番号: 左から 三重1・二重3 = {1,3}/右から 二重2・三重4 = {2,4} → 左から', '書き方: (二重の番号)-ペンテン-(三重の番号)-イン', '→ <b>3-ペンテン-1-イン</b> pent-3-en-1-yne']],
  };

  // 有機の練習用(授業プリントの課題から)
  const ORG = [
    ['CH3CH2CH2CH2CH3', 'ペンタン', 'pentane', ['C 5個の直鎖 → <b>ペンタン</b>']],
    ['CH3CH(CH3)CH2CH3', '2-メチルブタン(イソペンタン)', '2-methylbutane', ['一番長い鎖は C 4個 → ブタン', '枝 CH₃(メチル)が 2番(番号が小さくなる向き)', '→ <b>2-メチルブタン</b>']],
    ['C(CH3)4', '2,2-ジメチルプロパン(ネオペンタン)', '2,2-dimethylpropane', ['一番長い鎖は C 3個 → プロパン', '真ん中の C にメチル 2個 → 2,2-ジメチル', '→ <b>2,2-ジメチルプロパン</b>']],
    ['CH3CH(CH3)CH2CH(CH3)CH2CH3', '2,4-ジメチルヘキサン', '2,4-dimethylhexane', ['一番長い鎖は C 6個 → ヘキサン', 'メチルの位置: 左から 2,4/右から 3,5 → 2,4', 'メチル 2個 → ジメチル', '→ <b>2,4-ジメチルヘキサン</b>']],
    ['CH3CH(CH3)CH2CH(CH2CH3)CH2CH3', '4-エチル-2-メチルヘキサン', '4-ethyl-2-methylhexane', ['一番長い鎖は C 6個(エチルの枝の方へのばす)→ ヘキサン', '左から: メチル 2・エチル 4 → 最初の数が小さい', '枝はアルファベット順: ethyl → methyl', '→ <b>4-エチル-2-メチルヘキサン</b>']],
    ['CH3CH2CH(CH3)CH(CH3)CH2CH2CH(CH3)CH3', '2,5,6-トリメチルオクタン', '2,5,6-trimethyloctane', ['一番長い鎖は C 8個 → オクタン', 'メチルの位置: 左から 3,4,7/右から 2,5,6 → 最初の数が小さい 2,5,6', '→ <b>2,5,6-トリメチルオクタン</b>']],
    ['CH2=CH2', 'エテン(エチレン)', 'ethene (ethylene)', ['C 2個 → エタン、二重結合 → エン', '→ <b>エテン</b>、許される慣用名 エチレン']],
    ['CH2=CHCH3', 'プロペン(プロピレン)', 'propene (propylene)', ['C 3個 + 二重結合 → <b>プロペン</b>(1番にしかなれないので番号は省略)', '慣用名 プロピレン']],
    ['CH≡CH', 'エチン(アセチレン)', 'ethyne (acetylene)', ['C 2個 + 三重結合 → イン', '→ <b>エチン</b>、慣用名 アセチレン']],
    ['CH3CH=CHCH3', '2-ブテン', 'but-2-ene', ['C 4個 + 二重結合(2番と3番の間)', '→ <b>2-ブテン</b>']],
    ['CH2=CHCH=CH2', '1,3-ブタジエン', 'buta-1,3-diene', ['C 4個 + 二重結合 2つ(1番・3番)', '→ <b>1,3-ブタジエン</b>']],
    ['CH3C≡CCH=CHCH3', '2-ヘキセン-4-イン', 'hex-2-en-4-yne', ['C 6個、二重と三重 → エンイン', '番号: どちらから数えても {2,4} → 同じなら<b>二重結合を小さく</b>(右から: 二重2・三重4)', '→ <b>2-ヘキセン-4-イン</b>']],
    ['CH2=CHCH=CHC≡CH', '1,3-ヘキサジエン-5-イン', 'hexa-1,3-dien-5-yne', ['C 6個、二重 2つ + 三重 1つ → ジエンイン', 'どちらからも {1,3,5} → 二重結合を小さく(左から: 二重1,3・三重5)', '→ <b>1,3-ヘキサジエン-5-イン</b>']],
    ['CH3CH2OH', 'エタノール', 'ethanol', ['C 2個 → エタン、−OH → -オール', '→ <b>エタノール</b>(基官能命名法: エチルアルコール)']],
    ['CH3CHO', 'エタナール(アセトアルデヒド)', 'ethanal', ['C 2個、−CHO → -アール', '→ <b>エタナール</b>(慣用: アセトアルデヒド)']],
    ['CH3COOH', 'エタン酸(酢酸)', 'ethanoic acid', ['C 2個(COOH の C も数える)、−COOH → 〜酸 -oic acid', '→ <b>エタン酸</b>(慣用: 酢酸 acetic acid)']],
    ['CH3COC2H5', '2-ブタノン(エチルメチルケトン)', 'butan-2-one', ['C 4個(CH₃・CO・C₂H₅ を合わせる)→ ブタン、ケトン → -オン、2番', '→ <b>2-ブタノン</b>(基官能命名法: エチルメチルケトン)']],
    ['CH3COOC2H5', 'エタン酸エチル(酢酸エチル)', 'ethyl ethanoate', ['エステル: 酸の部分 CH₃COO− = エタン酸、アルコールの部分 C₂H₅ = エチル', '→ <b>エタン酸エチル</b>(慣用: 酢酸エチル ethyl acetate)']],
    ['C2H5OC2H5', 'エトキシエタン(ジエチルエーテル)', 'ethoxyethane', ['置換命名法: C₂H₅O− = エトキシ + エタン → <b>エトキシエタン</b>', '基官能命名法: エチル 2つ + エーテル → <b>ジエチルエーテル</b>']],
    ['CH3CHClCH3', '2-クロロプロパン(イソプロピルクロリド)', '2-chloropropane', ['C 3個 → プロパン、Cl は接頭語 クロロ、2番', '→ <b>2-クロロプロパン</b>(基官能命名法: イソプロピルクロリド)']],
    ['BrCH2CH2Br', '1,2-ジブロモエタン(エチレンジブロミド)', '1,2-dibromoethane', ['C 2個 → エタン、Br(ブロモ)が 1番と 2番 → 1,2-ジブロモ', '→ <b>1,2-ジブロモエタン</b>(基官能命名法: エチレンジブロミド)']],
    ['CH3CH(OH)CH3', '2-プロパノール(イソプロピルアルコール)', 'propan-2-ol', ['C 3個、−OH が 2番', '→ <b>2-プロパノール</b>(基官能命名法: イソプロピルアルコール)']],
    ['CH3CH(CH3)−', '1-メチルエチル(イソプロピル)', '1-methylethyl', ['手のある C を<b>1番</b>にする', '1番からの一番長い鎖は C 2個 → エチル、1番にメチル', '→ <b>1-メチルエチル</b>(慣用: イソプロピル)']],
    ['CH3CH(CH3)CH2−', '2-メチルプロピル(イソブチル)', '2-methylpropyl', ['手のある CH₂ が 1番 → 鎖 C 3個 → プロピル、2番にメチル', '→ <b>2-メチルプロピル</b>(慣用: イソブチル)']],
    ['CH3CH2CH(CH3)−', '1-メチルプロピル(第二ブチル)', '1-methylpropyl', ['手のある C が 1番 → 鎖 C 3個 → プロピル、1番にメチル', '→ <b>1-メチルプロピル</b>(慣用: 第二ブチル s-ブチル)']],
    ['(CH3)3C−', '1,1-ジメチルエチル(第三ブチル)', '1,1-dimethylethyl', ['手のある C が 1番 → 鎖 C 2個 → エチル、1番にメチル 2個', '→ <b>1,1-ジメチルエチル</b>(慣用: 第三ブチル t-ブチル)']],
    ['CH3CH(CH3)CH2CH2−', '3-メチルブチル(イソペンチル)', '3-methylbutyl', ['手のある CH₂ が 1番 → 鎖 C 4個 → ブチル、3番にメチル', '→ <b>3-メチルブチル</b>(慣用: イソペンチル)']],
    ['(CH3)3CCH2−', '2,2-ジメチルプロピル(ネオペンチル)', '2,2-dimethylpropyl', ['手のある CH₂ が 1番 → 鎖 C 3個 → プロピル、2番にメチル 2個', '→ <b>2,2-ジメチルプロピル</b>(慣用: ネオペンチル)']],
    ['CH3CH2C(CH3)2−', '1,1-ジメチルプロピル(第三ペンチル)', '1,1-dimethylpropyl', ['手のある C が 1番 → 鎖 C 3個 → プロピル、1番にメチル 2個', '→ <b>1,1-ジメチルプロピル</b>(慣用: 第三ペンチル)']],
    ['CH3CH2CH2CH(CH3)−', '1-メチルブチル', '1-methylbutyl', ['手のある C が 1番 → 鎖 C 4個 → ブチル、1番にメチル', '→ <b>1-メチルブチル</b>']],
  ];
  for (const [f, ja, en, how] of ORG) {
    if (CMP[f]) continue;
    const c = { f, ja, en, cat: 'yuki', how, drillOnly: true };
    COMPOUNDS.push(c);
    CMP[f] = c;
  }

  // イオンの練習用
  const IONS = [
    ['Cl^-', '塩化物イオン', 'chloride ion', ['単原子の陰イオン → -ide → 「〜化物イオン」', '→ <b>塩化物イオン</b>(「塩素イオン」は×)']],
    ['H^-', '水素化物イオン', 'hydride ion', ['H が電子をもらって −1 → hydride', '→ <b>水素化物イオン</b>(錯体の配位子ではヒドリド)']],
    ['O2^-', '超酸化物イオン', 'superoxide ion', ['O 2個で −1 → superoxide', '→ <b>超酸化物イオン</b>']],
    ['N3^-', 'アジ化物イオン / 三窒化物(1−)イオン', 'azide ion', ['N 3個で −1 → azide', '→ <b>アジ化物イオン</b>(数で言うと 三窒化物(1−)イオン)']],
    ['CN^-', 'シアン化物イオン', 'cyanide ion', ['-ide なので「〜化物イオン」', '→ <b>シアン化物イオン</b>(配位子ではシアニド・シアノ)']],
    ['OH^-', '水酸化物イオン', 'hydroxide ion', ['-ide → <b>水酸化物イオン</b>', 'OH の呼び名: ヒドロキシ(有機)・ヒドロキシル(ラジカル)・ヒドロキシド(配位子)']],
    ['SCN^-', 'チオシアン酸イオン', 'thiocyanate ion', ['-ate → 「〜酸イオン」', '→ <b>チオシアン酸イオン</b>']],
    ['NO3^-', '硝酸イオン', 'nitrate ion', ['HNO₃ 硝酸(-ic)の H が取れた → -ate → <b>硝酸イオン</b>']],
    ['NO2^-', '亜硝酸イオン', 'nitrite ion', ['HNO₂ 亜硝酸(-ous)→ -ite → <b>亜硝酸イオン</b>']],
    ['SO4^2-', '硫酸イオン', 'sulfate ion', ['H₂SO₄ 硫酸 → -ate → <b>硫酸イオン</b>']],
    ['SO3^2-', '亜硫酸イオン', 'sulfite ion', ['H₂SO₃ 亜硫酸 → -ite → <b>亜硫酸イオン</b>']],
    ['CO3^2-', '炭酸イオン', 'carbonate ion', ['H₂CO₃ 炭酸 → -ate → <b>炭酸イオン</b>']],
    ['HCO3^-', '炭酸水素イオン', 'hydrogencarbonate ion', ['H が1つ残った炭酸イオン → <b>炭酸水素イオン</b>']],
    ['PO4^3-', 'リン酸イオン', 'phosphate ion', ['H₃PO₄ の H が全部取れた → <b>リン酸イオン</b>']],
    ['HPO4^2-', 'リン酸水素イオン', 'hydrogenphosphate ion', ['H が1つ残る → <b>リン酸水素イオン</b>']],
    ['H2PO4^-', 'リン酸二水素イオン', 'dihydrogenphosphate ion', ['H が2つ残る → <b>リン酸二水素イオン</b>']],
    ['ClO^-', '次亜塩素酸イオン', 'hypochlorite ion', ['HClO 次亜塩素酸(hypo-ous)→ hypo-ite → <b>次亜塩素酸イオン</b>']],
    ['ClO2^-', '亜塩素酸イオン', 'chlorite ion', ['HClO₂ 亜塩素酸(-ous)→ -ite → <b>亜塩素酸イオン</b>']],
    ['ClO3^-', '塩素酸イオン', 'chlorate ion', ['HClO₃ 塩素酸(-ic)→ -ate → <b>塩素酸イオン</b>']],
    ['ClO4^-', '過塩素酸イオン', 'perchlorate ion', ['HClO₄ 過塩素酸(per-ic)→ per-ate → <b>過塩素酸イオン</b>']],
    ['Cu^2+', '銅(II)イオン / 銅(2+)イオン', 'copper(II) ion', ['陽イオンは 元素名+イオン。価数が何通りかある金属は(ローマ数字)か(電荷)', '→ <b>銅(II)イオン</b> = 銅(2+)イオン']],
    ['Cu^+', '銅(I)イオン', 'copper(I) ion', ['→ <b>銅(I)イオン</b>']],
    ['Fe^3+', '鉄(III)イオン', 'iron(III) ion', ['→ <b>鉄(III)イオン</b>(Fe²⁺ は 鉄(II)イオン)']],
    ['NH4^+', 'アンモニウムイオン / アザニウム', 'ammonium ion', ['NH₃ に H⁺ がついた → <b>アンモニウムイオン</b>(新しい名前: アザニウム)']],
    ['H3O^+', 'オキソニウムイオン / オキシダニウム', 'oxonium ion', ['H₂O に H⁺ がついた → <b>オキソニウムイオン</b>(新しい名前: オキシダニウム)']],
  ];
  for (const [f, ja, en, how] of IONS) {
    if (CMP[f]) continue;
    const c = { f, ja, en, cat: 'ion', how, drillOnly: true };
    COMPOUNDS.push(c);
    CMP[f] = c;
  }
  for (const c of COMPOUNDS) {
    const h = H[c.f];
    if (h) { c.cat = h[0]; c.how = h[1]; }
  }
})();

// わからなかったときの YouTube(検索結果を開く。いつでも新しい動画が出る)
(() => {
  const K = window.KAGAKU;
  K.YT = {
    nibun: [['酸化数とローマ数字の名前', '化合物 名前 酸化数 ローマ数字 酸化鉄(III)'], ['倍数接頭語(一酸化・二酸化…)', '無機化合物 命名法 倍数接頭語 四酸化二窒素']],
    san: [['オキソ酸の名前(次亜・亜・過)', 'オキソ酸 名前 次亜塩素酸 亜塩素酸 過塩素酸']],
    en: [['酸性塩・塩基性塩', '酸性塩 塩基性塩 正塩 名前 リン酸水素'], ['塩の名前の付け方', '塩 名前 付け方 硫酸ナトリウム 化学基礎']],
    ion: [['多原子イオンの名前', '多原子イオン 名前 覚え方 硫酸イオン 硝酸イオン']],
    sakutai: [['錯イオンの名前の付け方', '錯イオン 名前 付け方 配位子 ヘキサシアニド鉄'], ['錯体の命名法(IUPAC)', '錯体 命名法 配位子 アルファベット順']],
    yuki: [['アルカンの命名(枝分かれ)', 'IUPAC 命名法 アルカン 枝分かれ 位置番号'], ['アルケン・アルキンの命名', 'アルケン アルキン 命名法 ジエン エンイン'], ['アルキル基(イソプロピル・t-ブチル)', 'アルキル基 イソプロピル イソブチル t-ブチル 命名']],
  };
  K.YT_UNIT = {
    muki: [...K.YT.nibun, ...K.YT.san, ...K.YT.en],
    nyumon: [['化学式の名前の付け方(基本)', '化学式 名前 付け方 基本 化学基礎'], ...K.YT.nibun, ...K.YT.san, ...K.YT.sakutai.slice(0, 1), ...K.YT.yuki.slice(0, 1)],
    sakutai: K.YT.sakutai,
    yuki: [...K.YT.yuki, ['ベンゼン・芳香族の名前', 'ベンゼン 置換基 オルト メタ パラ 命名']],
    meimei: [...K.YT.yuki, ['異性体を全部書く', 'C5H12 構造異性体 書き方'], ['ベンゼン環の置換基(o・m・p)', 'ベンゼン 置換基 オルト メタ パラ 命名']],
    yougo: [['元素・単体・同位体・同素体', '元素 単体 同位体 同素体 違い 化学基礎'], ['原子価(手の数)', '原子価 価標 構造式 書き方']],
    kidou: [['混成軌道 sp³・sp²', '混成軌道 sp3 sp2 わかりやすく'], ['分子軌道 HOMO LUMO', '分子軌道 HOMO LUMO わかりやすく']],
    data: [['系統誤差と偶然誤差', '系統誤差 偶然誤差 違い'], ['標準偏差・正規分布', '標準偏差 正規分布 わかりやすく'], ['最小二乗法', '最小二乗法 わかりやすく']],
    sds: [['GHSの絵表示', 'GHS 絵表示 ピクトグラム 意味']],
    hourei: [['毒物・劇物と消防法の危険物', '毒物 劇物 違い 消防法 危険物 第4類']],
  };

  // ---- ルール(作り方)ごとのドリル: 先にルールと例題 → そのルールで解く問題 ----
  // steps は「考える順番」(問題のときにヒントとして出す)。ex は例題(ドリルの問題とは別の物質)。
  K.NAME_RULES = {
    nibun: [
      { id: 'n1', title: '金属+非金属(金属のイオンが1種類だけ)',
        point: '日本語は<b>後ろから</b>読む: 後ろの元素を「〜化」(O→酸化、Cl→塩化、S→硫化、I→ヨウ化、F→フッ化、C→炭化、N→窒化)にして、前の金属の名前を付ける。英語は<b>前から</b>: 金属 + 後ろの元素の -ide(oxide・chloride・sulfide…)。Na・K・Mg・Ca・Al など<b>イオンが1種類しかない金属</b>は、数もローマ数字も付けない。',
        steps: ['後ろ(陰性)の元素は? → 「〜化」/ -ide にする', '前の金属は何? イオンは1種類だけ?', '日本語: 「〜化」+ 金属/英語: 金属 + 〜ide'],
        ex: { f: 'MgO', steps: ['後ろの O → 酸化 / oxide', 'Mg は +2 にしかならない → 数は付けない', '→ <b>酸化マグネシウム</b> magnesium oxide'] },
        list: ['Na2O', 'NaCl', 'KCl'] },
      { id: 'n2', title: 'いろいろなイオンになる金属 → 酸化数(ローマ数字)',
        point: 'Fe・Cu・Sn・Hg・Mn・Cr・Ti などは何通りかのイオンになるので、<b>酸化数を計算</b>して (II)・(III) のように付ける。計算: O = −2、Cl・Br・I = −1 として、<b>全体が 0</b> になるように金属1個あたりの数を出す。',
        steps: ['後ろの元素のマイナスの合計は?(O は −2、Cl は −1 × 個数)', 'それを金属の個数で割ると、金属1個は + いくつ?', '日本語: 「〜化」+ 金属(ローマ数字)/英語: 金属(ローマ数字) + 〜ide'],
        ex: { f: 'CoCl2', steps: ['Cl: −1 × 2 = −2', 'Co は 1個 → <b>+2</b>', '→ <b>塩化コバルト(II)</b> cobalt(II) chloride'] },
        list: ['FeO', 'Fe2O3', 'Cu2O', 'CuO', 'MnO2', 'Cr2O3', 'TiCl4', 'SnCl2', 'SnCl4', 'FeCl2', 'FeCl3', 'Hg2I2'] },
      { id: 'n3', title: '非金属どうし → 数を倍数接頭語で言う',
        point: '非金属どうしは<b>個数を言う</b>: 一 mono・二 di・三 tri・四 tetra・五 penta・六 hexa。前の元素が1個なら「一」は言わない。どちらが後ろ(「〜化」)になるかは並び順 <b>B, Si, C, As, P, N, H, Se, S, I, Br, Cl, O, F</b>(後ろほど陰性)で決まる。',
        steps: ['並び順でどちらが後ろ(陰性)?', 'それぞれの個数は? → 一・二・三…/mono・di・tri…', '日本語: (数)+「〜化」+(数)+ 前の元素/英語: (数)前の元素 + (数)〜ide'],
        ex: { f: 'CCl4', steps: ['C と Cl → Cl が後ろ(陰性)', 'C 1個(言わない)・Cl 4個 → 四塩化 tetrachloride', '→ <b>四塩化炭素</b> carbon tetrachloride'] },
        list: ['CO', 'CO2', 'NO', 'NO2', 'N2O', 'N2O4', 'P2O5', 'SO3', 'SF6', 'S2Cl2', 'OF2', 'O3', 'SiC', 'ICl', 'H2S', 'Fe3O4'] },
      { id: 'n4', title: '成分が3つ以上・特別なイオンを含む',
        point: '陽性(または陰性)の成分が2つ以上あるときは、<b>英語のアルファベット順</b>に並べ、日本語もその順に読む。N₃⁻ はアジ化物イオン(azide)。',
        steps: ['陽性の成分・陰性の成分はそれぞれ何?', '2つ以上ある方を英語のアルファベット順に並べる', '数(二・三)や酸化数が必要か確かめる'],
        ex: { f: 'CaClF', steps: ['陽性: Ca、陰性: Cl と F', 'アルファベット順 chloride → fluoride', '→ <b>塩化フッ化カルシウム</b> calcium chloride fluoride'] },
        list: ['NaN3', 'KMgF3', 'PBr2Cl', 'SbCl2F'] },
    ],
    san: [
      { id: 's1', title: '基準のオキソ酸「〜酸」(-ic acid)を覚える',
        point: '元素ごとに<b>基準の酸</b>が決まっている: 硫酸 H₂SO₄・硝酸 HNO₃・リン酸 H₃PO₄・ホウ酸 H₃BO₃・炭酸 H₂CO₃・塩素酸 HClO₃。英語は 元素名 + -ic acid(sulfuric・nitric・phosphoric・boric・carbonic・chloric)。',
        steps: ['中心の元素は何?(H と O 以外)', 'その元素の基準の酸の O の数と同じ?', '同じなら「〜酸」/ -ic acid'],
        ex: { f: 'H2CO3', steps: ['中心は C(炭素)', '炭素の基準の酸 = 炭酸 H₂CO₃(O 3個)', '→ <b>炭酸</b> carbonic acid'] },
        list: ['H2SO4', 'HNO3', 'H3PO4', 'H3BO3', 'HClO3'] },
      { id: 's2', title: 'O の数で名前が変わる(過・亜・次亜)',
        point: '基準の酸と <b>O の数をくらべる</b>: 1つ多い = <b>過〜酸</b>(per-ic)、1つ少ない = <b>亜〜酸</b>(-ous)、2つ少ない = <b>次亜〜酸</b>(hypo-ous)。',
        steps: ['中心の元素の基準の酸は?(O は何個?)', 'この式の O は基準より多い? 少ない? いくつ?', '過〜酸/亜〜酸/次亜〜酸(per-ic/-ous/hypo-ous)を付ける'],
        ex: { f: 'HBrO4', steps: ['臭素の基準 = 臭素酸 HBrO₃(O 3個)', 'O 4個 → 1つ多い → 過〜酸', '→ <b>過臭素酸</b> perbromic acid'] },
        list: ['HClO4', 'HClO2', 'HClO', 'H2SO3', 'HNO2', 'H3PO3'] },
    ],
    en: [
      { id: 'e1', title: '塩基(水酸化物)= 水酸化〜',
        point: 'OH⁻ は水酸化物イオン(hydroxide)→ 日本語は「<b>水酸化</b> + 金属」、英語は 金属 + hydroxide。金属のイオンが何通りかあれば OH の数から酸化数を出して (ローマ数字)。',
        steps: ['OH が何個ついている?', '金属のイオンは1種類? 何通りか? → OH の数 = 金属のプラスの数', '水酸化 + 金属(必要ならローマ数字)'],
        ex: { f: 'Mg(OH)2', steps: ['OH が 2個', 'Mg は +2 だけ → ローマ数字はいらない', '→ <b>水酸化マグネシウム</b> magnesium hydroxide'] },
        list: ['NaOH', 'KOH', 'Ca(OH)2', 'Fe(OH)3', 'CuOH', 'NH3'] },
      { id: 'e2', title: '塩(正塩)= 陰イオンの名前 + 陽イオンの名前',
        point: '多原子イオンの名前を使う: SO₄²⁻ 硫酸イオン sulfate、NO₃⁻ 硝酸イオン nitrate、CO₃²⁻ 炭酸イオン carbonate、PO₄³⁻ リン酸イオン phosphate、ClO⁻ 次亜塩素酸イオン hypochlorite、CN⁻ シアン化物イオン cyanide。日本語は「〜酸 + 金属」(イオンは付けない)、英語は 金属 + 〜ate/〜ite/〜ide。',
        steps: ['陽イオン(前)と陰イオン(後ろ)に分ける', '陰イオンの名前は?(〜酸イオン/〜化物イオン)', '日本語: 陰イオン名(イオンを取る)+ 陽イオン名/英語: 陽イオン + 陰イオン'],
        ex: { f: 'CaSO4', steps: ['Ca²⁺ と SO₄²⁻', 'SO₄²⁻ = 硫酸イオン sulfate', '→ <b>硫酸カルシウム</b> calcium sulfate'] },
        list: ['Na2SO4', 'AgNO3', 'CaCO3', 'KCN', 'NaOCl', 'KSCN', '(NH4)Na2PO4'] },
      { id: 'e3', title: '酸性塩(H が残る)= 〜水素〜',
        point: '酸の H が残った陰イオンは「〜酸<b>水素</b>イオン」(hydrogen〜)。H が2つなら「二水素」。酸性塩は<b>陽イオンの数も言う</b>(リン酸水素<b>二</b>カリウム)。',
        steps: ['陰イオンに H が何個残っている?', '「〜酸(二)水素」の名前にする', '陽イオンの個数も言う(二・三)'],
        ex: { f: 'Na2HPO4', steps: ['HPO₄²⁻ = H が1つ残る → リン酸水素イオン hydrogenphosphate', 'Na が 2個 → 二ナトリウム disodium', '→ <b>リン酸水素二ナトリウム</b> disodium hydrogenphosphate'] },
        list: ['NaHCO3', 'NaHSO4', 'KH2PO4', 'K2HPO4'] },
      { id: 'e4', title: '塩基性塩(OH が残る)',
        point: '陰性の成分が2つ以上(Cl⁻ と OH⁻ など)→ <b>英語のアルファベット順</b>(carbonate → chloride → hydroxide)に並べ、それぞれの数も言う。',
        steps: ['陰性の成分を全部書き出す(Cl・CO₃・OH…)', 'アルファベット順に並べる', '数(二・三)と、金属の数・酸化数を確かめる'],
        ex: { f: 'CaCl(OH)', steps: ['陰性: Cl⁻ と OH⁻ → chloride → hydroxide の順', 'Ca は +2 だけ', '→ <b>塩化水酸化カルシウム</b> calcium chloride hydroxide'] },
        list: ['MgCl(OH)', 'Cu2CO3(OH)2', 'Cu2Cl(OH)3'] },
      { id: 'e5', title: '水和物(·H₂O)',
        point: '「·nH₂O」は<b>水和物</b>(hydrate)。水の数を 一・二・五… で言う: 一水和物 monohydrate、五水和物 pentahydrate。前の塩の名前 + (数)水和物。',
        steps: ['「·」の前の塩の名前は?', 'H₂O は何個?', '塩の名前 +(数)水和物'],
        ex: { f: 'CuSO4·5H2O', steps: ['CuSO₄ = 硫酸銅(II)', 'H₂O 5個 → 五水和物 pentahydrate', '→ <b>硫酸銅(II)五水和物</b> copper(II) sulfate pentahydrate'] },
        list: ['LiCl·H2O'] },
    ],
    ion: [
      { id: 'i1', title: '陽イオン = 元素名 + イオン',
        point: '陽イオンは「元素名 + イオン」。何通りかのイオンになる金属は (II)・(III) を付ける(銅(II)イオン)。NH₄⁺ アンモニウムイオン、H₃O⁺ オキソニウムイオンは特別な名前。',
        steps: ['何の元素の陽イオン?', '何通りかのイオンになる金属? → 電荷をローマ数字に', '元素名(ローマ数字)+ イオン'],
        ex: { f: 'Fe^2+', steps: ['鉄の陽イオン、電荷 +2', '鉄は +2 と +3 がある → (II)', '→ <b>鉄(II)イオン</b> iron(II) ion'] },
        list: ['Cu^2+', 'Cu^+', 'Fe^3+', 'NH4^+', 'H3O^+'] },
      { id: 'i2', title: '単原子などの陰イオン = 〜化物イオン(-ide)',
        point: '元素(や CN・OH)の陰イオンは -ide → 日本語は「<b>〜化物イオン</b>」(塩化物イオン)。「塩素イオン」は×。O₂²⁻ は過酸化物イオン(peroxide)、O₂⁻ は超酸化物イオン。',
        steps: ['何の元素(原子の集まり)の陰イオン?', '-ide の名前にする(chloride・fluoride…)', '日本語は「〜化物イオン」'],
        ex: { f: 'S^2-', steps: ['硫黄の陰イオン', '-ide → sulfide', '→ <b>硫化物イオン</b> sulfide ion'] },
        list: ['F^-', 'Cl^-', 'H^-', 'OH^-', 'CN^-', 'N3^-', 'O2^2-', 'O2^-'] },
      { id: 'i3', title: 'オキソ酸から H が取れたイオン = 〜酸イオン(-ate/-ite)',
        point: 'もとの酸の名前 + イオン。英語は <b>-ic acid → -ate</b>、<b>-ous acid → -ite</b>(硫酸 sulfuric → sulfate、亜硫酸 sulfurous → sulfite)。過・次亜もそのまま(perchlorate・hypochlorite)。',
        steps: ['H を付けると何の酸?(H₂SO₄ など)', 'その酸は -ic? -ous?(過・亜・次亜?)', '〜酸イオン/-ate か -ite'],
        ex: { f: 'BrO3^-', steps: ['H を付けると HBrO₃ = 臭素酸 bromic acid', '-ic → -ate', '→ <b>臭素酸イオン</b> bromate ion'] },
        list: ['NO3^-', 'NO2^-', 'SO4^2-', 'SO3^2-', 'CO3^2-', 'PO4^3-', 'ClO^-', 'ClO2^-', 'ClO3^-', 'ClO4^-', 'SCN^-'] },
      { id: 'i4', title: 'H が残った陰イオン = 〜酸水素イオン',
        point: '酸の H が一部残ったイオンは「〜酸<b>水素</b>イオン」(hydrogen〜)。H 2個は「二水素」(dihydrogen)。',
        steps: ['もとの酸と、残っている H の数は?', '1つ → 〜酸水素イオン、2つ → 〜酸二水素イオン', '英語は hydrogen/dihydrogen + 〜ate'],
        ex: { f: 'HSO4^-', steps: ['もとは硫酸 H₂SO₄、H が1つ残る', '→ 硫酸水素イオン', '→ <b>硫酸水素イオン</b> hydrogensulfate ion'] },
        list: ['HCO3^-', 'HPO4^2-', 'H2PO4^-'] },
    ],
    sakutai: [
      { id: 'k1', title: '錯イオン・電荷0の錯体の名前',
        point: '(1) 配位子の電荷から<b>中心金属の酸化数</b>を出す(NH₃・H₂O・CO は 0、Cl⁻・CN⁻・OH⁻ は −1)→ (2) 配位子を<b>名前のアルファベット順</b>に、数(ジ・トリ・テトラ・ペンタ・ヘキサ)を付けて並べる → (3) 中心金属(酸化数)。配位子名: NH₃ アンミン、H₂O アクア、CO カルボニル、Cl⁻ クロリド、CN⁻ シアニド、OH⁻ ヒドロキシド。',
        steps: ['配位子は何が何個? それぞれの電荷は?', '全体の電荷 − 配位子の電荷 = 中心金属の酸化数', '(数)配位子名(アルファベット順)+ 金属(ローマ数字)(+ イオン)'],
        ex: { f: '[Ag(NH3)2]^+', steps: ['NH₃(電荷0)が 2個 → ジアンミン', '全体 +1 → Ag は +1', '→ <b>ジアンミン銀(I)イオン</b> diamminesilver(I) ion'] },
        list: ['[Cr(H2O)6]^3+', '[Cu(NH3)4]^2+', 'Fe(CO)5', '[PtBrCl(NH3)2]'] },
      { id: 'k2', title: '錯陽イオンの塩 = 錯イオン名 + 〜塩化物/〜硫酸塩',
        point: '[ ] の外の陰イオン(Cl⁻・SO₄²⁻・NO₃⁻)から<b>錯イオンの電荷</b>を出し、中心金属の酸化数を計算。名前は「錯イオンの名前 + 陰イオン(塩化物・硫酸塩・硝酸塩)」。',
        steps: ['[ ] の外の陰イオンは何が何個? → 錯イオンの電荷', '配位子の電荷を引いて中心金属の酸化数', '錯イオン名 + 塩化物/硫酸塩/硝酸塩'],
        ex: { f: '[Zn(NH3)4]Cl2', steps: ['外の Cl⁻ 2個 → 錯イオンは +2', 'NH₃ は 0 → Zn は +2', '→ <b>テトラアンミン亜鉛(II)塩化物</b> tetraamminezinc(II) chloride'] },
        list: ['[Co(NH3)6]Cl3', '[Cr(H2O)6]Cl3', '[Co(NH3)5N3]SO4', '[CoCl(NH3)5]Cl2', '[CoCl(NH3)5]SO4', '[Fe(bpy)3]Cl2', '[Co(H2O)2(NH3)4]Cl3', '[Co(en)3]2(SO4)3', '[Cu(NH3)4](NO3)2'] },
      { id: 'k3', title: '錯陰イオンの塩 = 〜酸 + 陽イオン(-ate)',
        point: '錯イオンがマイナスのときは、金属の名前を「<b>〜酸</b>」にする(英語は -ate: ferrate・cobaltate・aluminate)。外の陽イオン(K⁺・Na⁺)の数から錯イオンの電荷 → 中心金属の酸化数。名前は「錯陰イオン名(〜酸)+ 陽イオン」。',
        steps: ['外の陽イオンは何が何個? → 錯イオンの電荷(マイナス)', '配位子の電荷を引いて中心金属の酸化数', '(数)配位子 + 金属(酸化数)酸 + 陽イオン'],
        ex: { f: 'Na[Al(OH)4]', steps: ['外の Na⁺ 1個 → 錯イオンは −1', 'OH⁻ −1 × 4 = −4 → Al は +3', '→ <b>テトラヒドロキシドアルミン酸ナトリウム</b> sodium tetrahydroxidoaluminate(III)'] },
        list: ['K3[Fe(CN)6]', 'K4[Fe(CN)6]', 'K2[PdCl4]', 'K2[Ni(CN)4]', 'K[Au(OH)4]', 'Li[AlH4]', 'Na3[Co(NO2)6]', 'NaPF6', 'NaPCl6', '[Pt(py)4][PtCl4]'] },
    ],
    yuki: [
      { id: 'y1', title: 'アルカン: 一番長い鎖 + 枝(メチル・エチル)',
        point: '(1) <b>一番長い炭素の鎖</b>を探す(C1 メタン・C2 エタン・C3 プロパン・C4 ブタン・C5 ペンタン・C6 ヘキサン・C7 ヘプタン・C8 オクタン)→ (2) 枝の位置の番号が<b>小さくなる向き</b>に番号を振る → (3) 枝の名前(メチル・エチル)を<b>アルファベット順</b>に、位置と数(ジ・トリ)を付けて前に置く。',
        steps: ['一番長い炭素の鎖は C 何個? → 〜アン', '枝は何がいくつ? 番号が小さくなる向きはどっち?', '位置-(数)枝名 + 主鎖の名前'],
        ex: { f: 'CH3CH(CH3)CH3', steps: ['一番長い鎖は C 3個 → プロパン', '真ん中(2番)に CH₃ が1つ', '→ <b>2-メチルプロパン</b> 2-methylpropane(慣用名 イソブタン)'] },
        list: ['CH3CH2CH2CH2CH3', 'CH3CH(CH3)CH2CH3', 'C(CH3)4', 'CH3CH(CH3)CH2CH(CH3)CH2CH3', 'CH3CH(CH3)CH2CH(CH2CH3)CH2CH3', 'CH3CH2CH(CH3)CH(CH3)CH2CH2CH(CH3)CH3'] },
      { id: 'y2', title: '二重結合・三重結合(エン・イン)',
        point: '二重結合 → 語尾「<b>エン</b>」(-ene)、三重結合 →「<b>イン</b>」(-yne)。2つなら ジエン。多重結合の位置の番号が<b>小さくなる向き</b>に番号を振り、同じなら<b>二重結合を小さく</b>。',
        steps: ['炭素は何個? 二重・三重結合はいくつ?', '多重結合の番号が小さくなる向きに番号を振る', '位置-〜エン/〜イン(両方あれば 〜エン〜イン)'],
        ex: { f: 'CH≡CCH3', steps: ['C 3個 → プロパン、三重結合 → イン', '三重結合は 1番(番号を書かなくても決まる)', '→ <b>プロピン</b> propyne'] },
        list: ['CH2=CH2', 'CH2=CHCH3', 'CH≡CH', 'CH3CH=CHCH3', 'CH2=CHCH=CH2', 'CH2=CHCH2CH=CHCH3', 'CH≡CCH=CHCH3', 'CH3C≡CCH=CHCH3', 'CH2=CHCH=CHC≡CH'] },
      { id: 'y3', title: '官能基 → 語尾・接頭語が変わる',
        point: '−OH → <b>〜オール</b>(-ol)、−CHO → <b>〜アール</b>(-al)、C=O(ケトン)→ <b>〜オン</b>(-one)、−COOH → <b>〜酸</b>(-oic acid)。Cl・Br は接頭語(クロロ・ブロモ)。官能基の C も主鎖に数え、官能基の番号が小さくなるように振る。',
        steps: ['官能基は何?(−OH・−CHO・C=O・−COOH・Cl・Br)', '官能基の C を含めて主鎖は C 何個?', '主鎖の名前 + 語尾(位置番号)/ハロゲンは前に'],
        ex: { f: 'CH3CH2CH2OH', steps: ['−OH → 〜オール', 'C 3個 → プロパン、OH は 1番', '→ <b>1-プロパノール</b> propan-1-ol'] },
        list: ['CH3OH', 'CH3CH2OH', 'CH3CH(OH)CH3', 'HCHO', 'CH3CHO', 'CH3COCH3', 'CH3COC2H5', 'CH3COOH', 'CH3CHClCH3', 'BrCH2CH2Br'] },
      { id: 'y4', title: 'エステル・エーテル',
        point: 'エステル R−COO−R′ =「<b>酸の名前 + アルコール側の基</b>」(エタン酸エチル = 酢酸エチル)。エーテル R−O−R′ は、置換命名法では長い方を主鎖、短い方を「〜オキシ」(メトキシ・エトキシ)、基官能命名法では「基 + 基 + エーテル」。',
        steps: ['COO(エステル)か、C−O−C(エーテル)か?', 'エステル: 酸の部分(C 何個?)とアルコールの部分の基は?/エーテル: 長い方と短い方は?', 'エステル: 〜酸〜イル/エーテル: 〜オキシ〜アン'],
        ex: { f: 'CH3COOCH3', steps: ['エステル。酸の部分 CH₃COO− = エタン酸(酢酸)', 'アルコール側 CH₃ = メチル', '→ <b>エタン酸メチル</b>(酢酸メチル) methyl ethanoate'] },
        list: ['HCOOC2H5', 'CH3COOC2H5', 'CH3OC2H5', 'C2H5OC2H5'] },
      { id: 'y5', title: 'アルキル基(手のある C を 1番に)',
        point: '基(−)は、<b>結合の手がある炭素を 1番</b>にして、そこから一番長い鎖を数える(C2 エチル・C3 プロピル・C4 ブチル)。枝の位置を番号で言う(イソプロピル = 1-メチルエチル)。',
        steps: ['手(−)のある炭素はどれ? → 1番', '1番から一番長い鎖は C 何個? → 〜イル', '枝の位置 -(数)メチル + 〜イル'],
        ex: { f: 'CH3CH2CH2−', steps: ['手のある CH₂ が 1番', '鎖は C 3個 → プロピル、枝なし', '→ <b>プロピル</b> propyl'] },
        list: ['CH3CH(CH3)−', 'CH3CH(CH3)CH2−', 'CH3CH2CH(CH3)−', '(CH3)3C−', 'CH3CH(CH3)CH2CH2−', '(CH3)3CCH2−', 'CH3CH2C(CH3)2−', 'CH3CH2CH2CH(CH3)−'] },
    ],
  };
  // ---- 授業プリント「物質の命名法」(p13〜19)と有機の課題(11/16)の順に並べ直す ----
  {
    const R = K.NAME_RULES;
    const get = (cat, id) => R[cat].find((r) => r.id === id);
    // 1-2 化学式と名称: (1) 陽性→陰性 → (2) 元素数(ギリシャ語の数詞) → (3) 酸化数 → 補足資料 原則1
    const n2 = get('nibun', 'n2'), n3 = get('nibun', 'n3'), n4 = get('nibun', 'n4');
    const n1 = {
      id: 'n1', title: '【1-2(1)】化学式は陽性→陰性、日本語名は後ろから(課題7〜11・問2)',
      point: '化学式は<b>電気的に陽性な成分を先、陰性な成分を後ろ</b>に書く(KCl・CO)。日本語名は<b>後ろ(陰性)から</b>読む: 後ろの元素を「〜化」(O→酸化、Cl→塩化、S→硫化、I→ヨウ化、F→フッ化、C→炭化)にして、前の成分の名前を付ける。英語は前から: 前の成分 + 後ろの元素の -ide。非金属どうしの並び順は B, Si, C, As, P, N, H, Se, S, I, Br, Cl, O, F(<b>後ろほど陰性</b>)。Na・K・Mg・Ca などイオンが1種類の金属は数も酸化数も付けない。',
      steps: ['どちらが陽性(前)・陰性(後ろ)?', '後ろの元素を「〜化」/ -ide にする', '日本語: 「〜化」+ 前の成分/英語: 前の成分 + 〜ide'],
      ex: { f: 'MgO', steps: ['陽性 Mg が前、陰性 O が後ろ', '後ろの O → 酸化 / oxide、Mg は +2 だけなので数は付けない', '→ <b>酸化マグネシウム</b> magnesium oxide'] },
      list: ['NaCl', 'Na2O', 'KCl', 'H2S', 'SiC'],
    };
    Object.assign(n3, { id: 'n2', title: '【1-2(2)】元素の数をギリシャ語の数詞で表す(課題12・13・問3)', list: n3.list.filter((f) => !['H2S', 'SiC'].includes(f)) });
    n3.point = 'ギリシャ語の数詞: 1 モノ mono・2 ジ di・3 トリ tri・4 テトラ tetra・5 ペンタ penta・6 ヘキサ hexa・7 ヘプタ hepta・8 オクタ octa・9 ノナ nona・10 デカ deca。日本語は 一・二・三…。<b>前の元素が1個なら「一」は言わない</b>(一酸化炭素)。' + n3.point.replace(/^非金属どうしは<b>個数を言う<\/b>: 一 mono・二 di・三 tri・四 tetra・五 penta・六 hexa。前の元素が1個なら「一」は言わない。/, '');
    Object.assign(n2, { id: 'n3', title: '【1-2(3)】酸化数をローマ数字で表す(課題14)' });
    n2.point = '<b>酸化数</b> = 原子が帯びている電荷を、電子の電荷の大きさを単位として表したもの(単体は 0)。金属の名前の後に( )を付け、その中に<b>ローマ数字</b>(I・II・III・IV…)で書く。' + n2.point;
    Object.assign(n4, { title: '【補足資料 原則1】定比組成命名法: 成分が3つ以上' });
    R.nibun = [n1, n3, n2, n4];
    // 1-3 イオンと基 → 1-4 酸の名称(オキソ酸 → 酸のイオン → 水素を含む酸イオン)
    const [i1, i2, i3, i4] = R.ion;
    Object.assign(i1, { title: '【1-3(1)】陽イオン = 元素名 + イオン' });
    Object.assign(i2, { title: '【1-3(2)】単原子の陰イオン = 〜化物イオン(例外 OH⁻)' });
    R.ion = [i1, i2];
    const [s1, s2] = R.san;
    Object.assign(s1, { title: '【1-4】基準のオキソ酸「〜酸」(-ic acid)' });
    Object.assign(s2, { title: '【1-4 表1】O の数で名前が変わる(過・亜・次亜)' });
    Object.assign(i3, { id: 's3', title: '【1-4 表1・表2】酸から H⁺ が取れたイオン = 〜酸イオン(-ate/-ite)' });
    Object.assign(i4, { id: 's4', title: '【1-4 例)】水素を含む酸イオン = 〜酸水素イオン' });
    R.san = [s1, s2, i3, i4];
    for (const cp of K.COMPOUNDS) if ([...i3.list, ...i4.list].includes(cp.f)) cp.cat = 'san';
    // 1-5 塩基 → 1-6 塩(中性塩・酸性塩・塩基性塩)→ 水和物
    const tE = ['【1-5】塩基の名称 = 水酸化〜(課題15)', '【1-6 1)】塩(中性塩)= 陰イオン名 + 陽イオン名(課題16)', '【1-6 2)】酸性塩(H が残る)= 〜水素〜(課題16)', '【1-6 3)】塩基性塩(OH が残る)(課題16)', '【補足資料】水和物(·H₂O)'];
    R.en.forEach((r, i) => { r.title = tE[i]; });
    // 1-7 配位化合物(錯体)
    const tK = ['【1-7】錯イオン・電荷0の錯体の名前(配位子の読み方と並べ方)', '【1-7 陽イオン錯体】錯イオン名 + 〜塩化物/〜硫酸塩(課題18)', '【1-7 陰イオン錯体】〜酸 + 陽イオン(課題17)'];
    R.sakutai.forEach((r, i) => { r.title = tK[i]; });
    // 有機(授業プリント 11/16): 課題2・3・5 → 課題2-2 → 課題4・7 → 問1 → 問1〜3
    const [y1, y2, y3, y4, y5] = R.yuki;
    y1.title = '【有機 課題2・3・5】アルカン: 一番長い鎖 + 枝(イソ・ネオも)';
    y2.title = '【有機 課題2-2】二重結合・三重結合(エン・イン)';
    y5.title = '【有機 課題4・7】アルキル基(手のある C を 1番に)';
    y3.title = '【有機 問1】官能基 → 語尾・接頭語が変わる';
    y4.title = '【有機 問1〜3】エステル・エーテル(基官能命名法・慣用名)';
    R.yuki = [y1, y2, y5, y3, y4];
    // 種類もプリントの順に
    const L = { nibun: '酸化物・二元化合物(1-2)', ion: 'イオン(1-3)', san: '酸・酸のイオン(1-4)', en: '塩基・塩・水和物(1-5・1-6)', sakutai: '錯体(1-7)', yuki: '有機(11/16の課題)' };
    K.NAME_CATS = ['nibun', 'ion', 'san', 'en', 'sakutai', 'yuki'].map((id) => ({ id, label: L[id] }));
    const d17 = K.PLAN.find((p) => p.d === '2026-12-17');
    if (d17) d17.drill = ['ion', 'san'];
  }
  // ---- ゼロからでもわかるように: 用語の説明・元素の読み方・ルールごとの「やさしく言うと」 ----
  K.NAME_BASICS = `
    <p><b>① 化学式の読み方</b>: アルファベットの大文字から始まるまとまりが<b>1つの元素</b>(Na・O・Cl…)。右下の小さい数字はその元素の<b>個数</b>。<br>例: Na₂O = Na(ナトリウム)が <b>2個</b>、O(酸素)が <b>1個</b>(1は書かない)。</p>
    <p><b>② 金属と非金属</b>: 金属 = Na・K・Mg・Ca・Al・Fe・Cu など(周期表の左〜真ん中)。非金属 = H・C・N・O・F・P・S・Cl・Br・I など(右上)。</p>
    <p><b>③ 陽性・陰性</b>: 陽性 = 電子を<b>出して</b>プラスになりやすい(金属・H)。陰性 = 電子を<b>もらって</b>マイナスになりやすい(O・Cl・F など)。<b>化学式は陽性が前、陰性が後ろ</b>。</p>
    <p><b>④ イオン</b>: 電気を帯びた粒。プラスが<b>陽イオン</b>(Na⁺)、マイナスが<b>陰イオン</b>(Cl⁻)。右上の「2+」「−」は電気の量(電荷)。</p>
    <p><b>⑤ 全体は 0</b>: 化合物はプラスとマイナスが<b>ちょうど打ち消し合って 0</b> になる。Na⁺ 2個(+2)と O²⁻ 1個(−2)で Na₂O。</p>
    <p><b>⑥ 名前の向き</b>: <b>日本語は後ろから</b>読む(NaCl → 塩化 + ナトリウム)、<b>英語は前から</b>読む(sodium chloride)。これだけで半分の問題が解けます。</p>`;
  K.ELEM = { H: '水素 hydrogen', Li: 'リチウム lithium', B: 'ホウ素 boron', C: '炭素 carbon', N: '窒素 nitrogen', O: '酸素 oxygen', F: 'フッ素 fluorine', Na: 'ナトリウム sodium', Mg: 'マグネシウム magnesium', Al: 'アルミニウム aluminium', Si: 'ケイ素 silicon', P: 'リン phosphorus', S: '硫黄 sulfur', Cl: '塩素 chlorine', K: 'カリウム potassium', Ca: 'カルシウム calcium', Ti: 'チタン titanium', Cr: 'クロム chromium', Mn: 'マンガン manganese', Fe: '鉄 iron', Co: 'コバルト cobalt', Ni: 'ニッケル nickel', Cu: '銅 copper', Zn: '亜鉛 zinc', Br: '臭素 bromine', Ag: '銀 silver', Sn: 'スズ tin', Sb: 'アンチモン antimony', I: 'ヨウ素 iodine', Pd: 'パラジウム palladium', Pt: '白金 platinum', Au: '金 gold', Hg: '水銀 mercury' };
  const EASY = {
    n1: '2つの元素がくっついた物の名前は、<b>うしろの元素に「化」を付けて先に言い、前の元素をあとに言う</b>だけ。NaCl なら「塩(素)+化」→「塩化」、そのあと「ナトリウム」で <b>塩化ナトリウム</b>。O は「酸化」、S は「硫化」と、元素名の1文字目+「化」になると思えばOK。',
    n2: '非金属どうしは、<b>何個ずつあるかをそのまま数字で言う</b>。CO₂ は C が1個、O が2個 → 「<b>二</b>酸化炭素」。前の元素が1個のときだけ「一」は言わない(一酸化炭素の「一」は O の数)。',
    n3: '鉄や銅は、プラスの大きさが<b>何通りもある</b>(Fe²⁺ と Fe³⁺)。どっちなのかを ( ) の中にローマ数字(I=1・II=2・III=3・IV=4)で書く。<b>O は −2、Cl は −1</b> と決まっているので、「全体が 0 になるには金属1個が + いくつ?」を計算すればわかる。',
    n4: '成分が3つ以上あるときも、やることは同じ「後ろから読む」。ただし<b>同じ側に2つあるときは、英語のアルファベット順</b>に並べる。',
    i1: 'プラスのイオンは簡単。<b>元素の名前に「イオン」を付けるだけ</b>(Na⁺ = ナトリウムイオン)。鉄や銅のように何通りもあるものは (II) などを付ける。',
    i2: 'マイナスのイオン(1種類の元素)は、<b>「〜化物イオン」</b>。Cl⁻ は「塩化物イオン」。「塩素イオン」とは言わないので注意。OH⁻ は「水酸化物イオン」。',
    s1: '酸は<b>元素ごとに決まった「基準の名前」を覚える</b>しかない(5つだけ): H₂SO₄ 硫酸、HNO₃ 硝酸、H₃PO₄ リン酸、H₃BO₃ ホウ酸、HClO₃ 塩素酸。',
    s2: '基準の酸と<b>O の数だけくらべる</b>。O が1つ多い → 「過」を付ける。1つ少ない → 「亜」。2つ少ない → 「次亜」。H₂SO₃ は硫酸 H₂SO₄ より O が1つ少ない → <b>亜</b>硫酸。',
    s3: '酸から H を取ったマイナスのイオンは、<b>酸の名前のうしろに「イオン」を付ける</b>だけ(H₂SO₄ 硫酸 → SO₄²⁻ 硫酸イオン)。英語は -ic → -ate、-ous → -ite に変える。',
    s4: 'H が少し残ったイオンは、「〜酸<b>水素</b>イオン」。H が2個なら「二水素」。HCO₃⁻ は炭酸イオンに H が1個残っている → 炭酸水素イオン。',
    e1: 'OH がついていたら「<b>水酸化〜</b>」。NaOH = 水酸化ナトリウム。OH の数は言わなくてよい(鉄・銅だけは (II)・(III) を付ける)。',
    e2: '塩(えん)は「<b>マイナスのイオンの名前 + プラスのイオンの名前</b>」。Na₂SO₄ は SO₄(硫酸イオン)+ Na → 「硫酸ナトリウム」(イオンという言葉は取る)。',
    e3: 'H が残っていたら「〜<b>水素</b>〜」を入れる。NaHCO₃ = 炭酸 + 水素 + ナトリウム → 炭酸水素ナトリウム。',
    e4: 'OH が残っていたら、マイナス側が2種類になる → 英語のアルファベット順に並べて全部言う(塩化 + 水酸化 + マグネシウム)。',
    e5: '「·H₂O」は<b>水がくっついている</b>しるし。水の数を言って「〜水和物」を付ける。',
    k1: '錯体は「<b>真ん中の金属</b>に、まわりの分子やイオン(配位子)が何個かくっついたもの」。名前は「<b>(数)まわりの物の名前 + 金属(酸化数)</b>」。NH₃ は「アンミン」、H₂O は「アクア」と呼ぶ。',
    k2: '[ ] の外にマイナスのイオン(Cl⁻ など)がある形。まず[ ]の中の名前を作り、うしろに「塩化物」「硫酸塩」を付ける。',
    k3: '[ ] の外にプラスのイオン(K⁺・Na⁺)がある形。[ ]の中がマイナスになるので、金属の名前を「〜<b>酸</b>」に変えて(鉄 → 鉄酸)、最後に「カリウム」などを付ける。',
    y1: '有機物は<b>炭素(C)を数える</b>のが全部。1個 メタン、2 エタン、3 プロパン、4 ブタン、5 ペンタン、6 ヘキサン…。一番長くつながった C の数が名前の土台。枝(CH₃)が付いていたら「メチル」と前に足す。',
    y2: 'C と C の間が <b>=(二重)なら「エン」、≡(三重)なら「イン」</b>。ブタン(C4)に二重結合 → ブテン。',
    y5: '手(−)が出ている形の名前。<b>手のある C を1番</b>にして数え、最後を「〜イル」(エチル・プロピル)にする。',
    y3: '−OH が付くと「〜オール」(エタノール)、−COOH が付くと「〜酸」(エタン酸=酢酸)、−CHO は「〜アール」、C=O は「〜オン」。<b>付いている物で語尾が変わる</b>だけ。',
    y4: 'エステルは「<b>酸の名前 + 相手の名前</b>」(酢酸エチル)。エーテルは O をはさんだ2つの部分を言う(ジエチルエーテル)。',
  };
  for (const rs of Object.values(K.NAME_RULES)) for (const r of rs) if (EASY[r.id]) r.easy = EASY[r.id];
  K.RULE_OF = {};
  for (const [cat, rs] of Object.entries(K.NAME_RULES)) for (const r of rs) { r.cat = cat; for (const f of r.list) K.RULE_OF[f] = r; }
})();
