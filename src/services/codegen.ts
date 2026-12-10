import { requestToCurl, stripJsonComments } from './importExport';

const q = (s: any) => JSON.stringify(String(s ?? ''));

export function genCode(lang: string, r: any): string {
  const url = r.url || '';
  const method = (r.method || 'GET').toUpperCase();
  const headers = (r.headers || []).filter((h: any) => h.enabled !== false && h.key);
  let bodyRaw: string | undefined = r.body?.raw;
  if (typeof bodyRaw === 'string') {
    const ct = (headers.find((h: any) => h.key.toLowerCase() === 'content-type')?.value || '').toLowerCase();
    if (r.body?.type === 'json' || ct.includes('json')) bodyRaw = stripJsonComments(bodyRaw);
  }
  const cleanReq = bodyRaw === r.body?.raw ? r : { ...r, body: { ...r.body, raw: bodyRaw } };
  switch (lang) {
    case 'curl':
      return requestToCurl(cleanReq);
    case 'axios': {
      const hObj = Object.fromEntries(headers.map((h: any) => [h.key, h.value]));
      const cfg = { method: method.toLowerCase(), url, headers: hObj, ...(bodyRaw ? { data: bodyRaw } : {}) };
      return `import axios from 'axios';\n\naxios(${JSON.stringify(cfg, null, 2)})\n  .then(res => console.log(res.data))\n  .catch(err => console.error(err));`;
    }
    case 'python': {
      const hLines = headers.map((h: any) => `    '${h.key}': '${h.value}'`).join(',\n');
      let s = `import requests\n\nurl = '${url}'\nheaders = {\n${hLines}\n}\n`;
      if (bodyRaw) s += `data = ${JSON.stringify(bodyRaw)}\n`;
      s += `response = requests.${method.toLowerCase()}(url, headers=headers${bodyRaw ? ', data=data' : ''})\nprint(response.text)`;
      return s;
    }
    case 'csharp': {
      const lines: string[] = [];
      lines.push('using System;');
      lines.push('using System.Net.Http;');
      lines.push('using System.Net.Http.Headers;');
      lines.push('using System.Text;');
      lines.push('using System.Threading.Tasks;');
      lines.push('');
      lines.push('class Program');
      lines.push('{');
      lines.push('    static async Task Main()');
      lines.push('    {');
      lines.push('        using var client = new HttpClient();');
      lines.push(`        var request = new HttpRequestMessage(HttpMethod.${method[0]}${method.slice(1).toLowerCase()}, ${q(url)});`);
      headers.forEach((h: any) => {
        if (h.key.toLowerCase() === 'content-type') return;
        lines.push(`        request.Headers.TryAddWithoutValidation(${q(h.key)}, ${q(h.value)});`);
      });
      if (bodyRaw) {
        const ct = headers.find((h: any) => h.key.toLowerCase() === 'content-type')?.value || 'application/json';
        lines.push(`        request.Content = new StringContent(${q(bodyRaw)}, Encoding.UTF8, ${q(ct)});`);
      }
      lines.push('        var response = await client.SendAsync(request);');
      lines.push('        var body = await response.Content.ReadAsStringAsync();');
      lines.push('        Console.WriteLine(body);');
      lines.push('    }');
      lines.push('}');
      return lines.join('\n');
    }
    case 'java': {
      return `// ${method} ${url}\n// Use HttpURLConnection or OkHttp`;
    }
    default:
      return '';
  }
}
