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
console.log('md ok');
