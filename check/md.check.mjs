// Self-check for the chat's small markdown renderer: node check/md.check.mjs
import assert from 'node:assert';
import { md } from '../renderer/md.js';

assert.strictEqual(md('Hello **you** and *me* with `x<y`'), '<p>Hello <b>you</b> and <i>me</i> with <code>x&lt;y</code></p>');
assert.strictEqual(md('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
assert.strictEqual(md('- one\n- **two**'), '<ul><li>one</li><li><b>two</b></li></ul>');
assert.strictEqual(md('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
assert.strictEqual(md('## Done\nPlaced Q1.\n\nNext para'), '<h2>Done</h2><p>Placed Q1.</p><p>Next para</p>');
assert.strictEqual(md('```js\nif (a < b) x();\n```'), '<pre><code>if (a &lt; b) x();</code></pre>');
assert.strictEqual(md('line one\nline two'), '<p>line one<br>line two</p>');
assert.strictEqual(md('[link](javascript:alert(1))'), '<p>[link](javascript:alert(1))</p>'); // links stay plain text
assert.strictEqual(md('a ** b'), '<p>a ** b</p>');
assert.strictEqual(md('`**x**` and ***y*** ~~z~~'), '<p><code>**x**</code> and <b><i>y</i></b> <s>z</s></p>');
// tables: sides, a short row, a | in code, text right above, text after
assert.strictEqual(md('Scores:\n| Test | Min |\n|---|--:|\n| SAT | **620** |\n| `a|b` |\n\nDone'), '<p>Scores:</p><div class="tw"><table><thead><tr><th>Test</th><th class="end">Min</th></tr></thead><tbody><tr><td>SAT</td><td class="end"><b>620</b></td></tr><tr><td><code>a|b</code></td><td class="end"></td></tr></tbody></table></div><p>Done</p>');
assert.match(md('a | b\n:-: | ---\n1<br>2 | <img src=x>'), /<th class="mid">a<\/th>.*<td class="mid">1<br>2<\/td><td>&lt;img src=x&gt;<\/td>/);
assert.strictEqual(md('this | that\nnext'), '<p>this | that<br>next</p>'); assert.strictEqual(md('Title\n---'), '<p>Title</p><hr>');
// lists: nested, going on after a gap or something in between, tasks
assert.strictEqual(md('1. a\n   - x\n   - y\n2. b'), '<ol><li>a<ul><li>x</li><li>y</li></ul></li><li>b</li></ol>');
assert.strictEqual(md('1. a\n\n2. b\n\nend'), '<ol><li>a</li><li>b</li></ol><p>end</p>'); assert.strictEqual(md('1. a\n- x\n2. b'), '<ol><li>a</li></ol><ul><li>x</li></ul><ol start="2"><li>b</li></ol>');
assert.strictEqual(md('1. a\n\n   more\n   ```\n   c\n   ```'), '<ol><li>a<p>more</p><pre><code>c</code></pre></li></ol>');
assert.strictEqual(md('- [x] done\n- [ ] not'), '<ul><li class="tk on">done</li><li class="tk">not</li></ul>');
assert.strictEqual(md('> a\n> - b\n\n***\n#### c'), '<blockquote><p>a</p><ul><li>b</li></ul></blockquote><hr><h3>c</h3>');
// links: web addresses only, and nothing gets out of the attribute
assert.strictEqual(md('[**T**](https://a.com/x_(1)) https://b.co/a*b*c.'), '<p><a href="https://a.com/x_(1)" title="https://a.com/x_(1)"><b>T</b></a> <a href="https://b.co/a*b*c" title="https://b.co/a*b*c">https://b.co/a*b*c</a>.</p>');
assert.ok(!/<a|onx="/.test(md('[a](data:text/html,x) [b](file:///c:/x) [c](https://a.com/"onx="1)').replace(/<a href="https:\/\/a\.com\/[^"]*" title="[^"]*">/g, '')));
md('>'.repeat(5000) + ' x'); md('- '.repeat(5000)); // silly depth ends
console.log('md ok');
