// 変えたファイルから、動かすテストを決める(GitHub Actions と手元で使う)。
//   node tests/pick.js <変えたファイル…>  → 動かすテストのファイル(空白区切り)/ ALL(全部)/ 空(テスト不要)
// アプリのフォルダとそのテストだけを変えたときは、そのアプリのテストだけ。それ以外(共通の部品・manaba課題アプリ・
// 設定など)を変えたときは全部。説明の文章(.md)だけならテストしない。
const APPS = [
  { test: 'tests/kanyu.spec.js', files: [/^kanyu\//, /^tests\/kanyu\.spec\.js$/] },
  { test: 'tests/okuru.spec.js', files: [/^okuru\//, /^tests\/okuru\.spec\.js$/, /^tests\/fixtures\/fake-bus\.js$/] },
  { test: 'tests/kagaku.spec.js', files: [/^kagaku\//, /^tests\/kagaku\.spec\.js$/] },
  { test: 'tests/aki.spec.js', files: [/^aki\//, /^tests\/aki\.spec\.js$/, /^tests\/fixtures\/timetree\.html$/] },
  { test: 'tests/veo', files: [/^veo\//, /^tests\/veo[\w-]*\.spec\.js$/, /^tests\/fixtures\/veo\//] },
];

function pick(files) {
  const tests = new Set();
  for (const f of files.map((s) => s.trim()).filter(Boolean)) {
    if (/\.md$/.test(f)) continue;
    const app = APPS.find((a) => a.files.some((re) => re.test(f)));
    if (!app) return 'ALL';
    tests.add(app.test);
  }
  return [...tests].join(' ');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.length ? args : require('fs').readFileSync(0, 'utf8').split('\n');
  process.stdout.write(pick(files) + '\n');
}
module.exports = { pick };
