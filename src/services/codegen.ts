import { requestToCurl } from './importExport';

export function genCode(lang: string, r: any): string {
  const url = r.url || '';
  const method = (r.method || 'GET').toUpperCase();
  const headers = (r.headers || []).filter((h: any) => h.enabled !== false && h.key);
  const bodyRaw = r.body?.raw;
  switch (lang) {
    case 'curl':
      return requestToCurl(r);
    case 'fetch': {
      const hObj = Object.fromEntries(headers.map((h: any) => [h.key, h.value]));
      let opts = `method: '${method}',\n  headers: ${JSON.stringify(hObj, null, 2)}`;
      if (bodyRaw) opts += `,\n  body: ${JSON.stringify(bodyRaw)}`;
      return `fetch('${url}', {\n  ${opts}\n})\n  .then(res => res.json())\n  .then(data => console.log(data));`;
    }
    case 'axios': {
      const hObj = Object.fromEntries(headers.map((h: any) => [h.key, h.value]));
      const cfg = { method: method.toLowerCase(), url, headers: hObj, ...(bodyRaw ? { data: bodyRaw } : {}) };
      return `import axios from 'axios';\n\naxios(${JSON.stringify(cfg, null, 2)})\n  .then(res => console.log(res.data))\n  .catch(err => console.error(err));`;
    }
    case 'node': {
      return `const https = require('https');\n// ${method} ${url}\n// headers: ${JSON.stringify(headers)}\n// body: ${bodyRaw || ''}`;
    }
    case 'python': {
      const hLines = headers.map((h: any) => `    '${h.key}': '${h.value}'`).join(',\n');
      let s = `import requests\n\nurl = '${url}'\nheaders = {\n${hLines}\n}\n`;
      if (bodyRaw) s += `data = ${JSON.stringify(bodyRaw)}\n`;
      s += `response = requests.${method.toLowerCase()}(url, headers=headers${bodyRaw ? ', data=data' : ''})\nprint(response.text)`;
      return s;
    }
    case 'java': {
      return `// ${method} ${url}\n// Use HttpURLConnection or OkHttp`;
    }
    default:
      return '';
  }
}