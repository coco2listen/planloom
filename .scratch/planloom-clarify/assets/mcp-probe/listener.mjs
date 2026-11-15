import http from 'node:http';
http.createServer((q, r) => { console.log(new Date().toISOString(), q.method, q.url); r.end('probe-ok'); }).listen(Number(process.argv[2]), '127.0.0.1');
