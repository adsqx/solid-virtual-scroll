import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, normalize } from 'node:path';
import { here } from './common.mjs';

const style = `html,body{margin:0}
#box{width:400px;height:600px}
.fill{display:block;height:100%;overflow:auto}
virtua-vlist{display:block}
.row{box-sizing:border-box;padding:8px 12px;border-bottom:1px solid #ccc;font:14px/20px Arial;overflow-wrap:anywhere}
.fixed .row{height:40px;overflow:hidden;white-space:nowrap}`;

const page = (framework, name, fixed) => `<!doctype html><meta charset="utf-8"><title>${framework} ${name}</title>
<style>${style}</style><body${fixed ? ' class="fixed"' : ''}><div id="box"></div>
<script src="/probe.js"></script><script type="module" src="/out/${framework}/${name}.js"></script>`;

export async function serve(port = 0) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const match = /^\/(\w+)\/(\w+)$/.exec(url.pathname);
      if (match) {
        response.setHeader('content-type', 'text/html');
        return response.end(page(match[1], match[2], url.searchParams.has('fixed')));
      }
      const path = normalize(url.pathname);
      if (path !== '/probe.js' && !path.startsWith('/out/')) throw Error('not found');
      const body = await readFile(join(here, path));
      response.setHeader('content-type', 'text/javascript');
      response.end(body);
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise(done => server.listen(port, '127.0.0.1', done));
  return { server, url: 'http://127.0.0.1:' + server.address().port };
}

if (process.argv[1]?.endsWith('serve.mjs')) {
  const { url } = await serve(4191);
  console.log(url + '/solid/ours  (frameworks: solid, react, angular; add ?fixed for 40 px rows)');
}
