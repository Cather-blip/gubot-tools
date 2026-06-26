(function () {
  'use strict';

  var EXPORTER_ID = '__xiaomanFbLeadExporter';
  var EXPORTER_VERSION = '2026.06.26.1';
  var DEFAULT_MAX_PAGES = 500;
  var HEADERS = [
    '创建时间',
    '客户姓名',
    '邮箱',
    '电话',
    '国家',
    '业务员'
  ];

  var COUNTRY_PREFIXES = [
    ['1242', '巴哈马'],
    ['1246', '巴巴多斯'],
    ['1264', '安圭拉'],
    ['1268', '安提瓜和巴布达'],
    ['1284', '英属维尔京群岛'],
    ['1340', '美属维尔京群岛'],
    ['1345', '开曼群岛'],
    ['1441', '百慕大'],
    ['1473', '格林纳达'],
    ['1649', '特克斯和凯科斯群岛'],
    ['1664', '蒙特塞拉特'],
    ['1670', '北马里亚纳群岛'],
    ['1671', '关岛'],
    ['1684', '美属萨摩亚'],
    ['1721', '荷属圣马丁'],
    ['1758', '圣卢西亚'],
    ['1767', '多米尼克'],
    ['1784', '圣文森特和格林纳丁斯'],
    ['1787', '波多黎各'],
    ['1809', '多米尼加'],
    ['1829', '多米尼加'],
    ['1849', '多米尼加'],
    ['1868', '特立尼达和多巴哥'],
    ['1869', '圣基茨和尼维斯'],
    ['1876', '牙买加'],
    ['971', '阿联酋'],
    ['966', '沙特阿拉伯'],
    ['965', '科威特'],
    ['964', '伊拉克'],
    ['963', '叙利亚'],
    ['962', '约旦'],
    ['961', '黎巴嫩'],
    ['960', '马尔代夫'],
    ['886', '中国台湾'],
    ['880', '孟加拉国'],
    ['856', '老挝'],
    ['855', '柬埔寨'],
    ['852', '中国香港'],
    ['84', '越南'],
    ['82', '韩国'],
    ['81', '日本'],
    ['66', '泰国'],
    ['65', '新加坡'],
    ['64', '新西兰'],
    ['63', '菲律宾'],
    ['62', '印度尼西亚'],
    ['61', '澳大利亚'],
    ['60', '马来西亚'],
    ['58', '委内瑞拉'],
    ['57', '哥伦比亚'],
    ['56', '智利'],
    ['55', '巴西'],
    ['54', '阿根廷'],
    ['53', '古巴'],
    ['52', '墨西哥'],
    ['51', '秘鲁'],
    ['49', '德国'],
    ['48', '波兰'],
    ['47', '挪威'],
    ['46', '瑞典'],
    ['45', '丹麦'],
    ['44', '英国'],
    ['43', '奥地利'],
    ['41', '瑞士'],
    ['40', '罗马尼亚'],
    ['39', '意大利'],
    ['34', '西班牙'],
    ['33', '法国'],
    ['32', '比利时'],
    ['31', '荷兰'],
    ['30', '希腊'],
    ['27', '南非'],
    ['20', '埃及'],
    ['7', '俄罗斯/哈萨克斯坦'],
    ['1', '美国/加拿大']
  ];

  var previousExporter = window[EXPORTER_ID];
  if (previousExporter && previousExporter.version === EXPORTER_VERSION) {
    previousExporter.show();
    return;
  }
  if (previousExporter && typeof previousExporter.destroy === 'function') {
    previousExporter.destroy();
  } else {
    var oldPanel = document.getElementById(EXPORTER_ID + '_panel');
    if (oldPanel) oldPanel.remove();
  }

  var state = {
    rows: new Map(),
    running: false,
    startedAt: new Date()
  };

  function textOf(node) {
    return (node && node.innerText ? node.innerText : '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  function splitLines(text) {
    return String(text || '')
      .split(/\n+/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
  }

  function clean(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function normalizePhone(value) {
    var digits = String(value || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    return digits;
  }

  function inferCountry(phone) {
    var digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits) return '';

    for (var i = 0; i < COUNTRY_PREFIXES.length; i += 1) {
      if (digits.indexOf(COUNTRY_PREFIXES[i][0]) === 0) {
        return COUNTRY_PREFIXES[i][1];
      }
    }
    return '';
  }

  function matchFirst(text, regex) {
    var match = String(text || '').match(regex);
    return match ? clean(match[1] || match[0]) : '';
  }

  function dateOnly(value) {
    return matchFirst(value, /(20\d{2}[-/]\d{2}[-/]\d{2})/);
  }

  function pickFirstLine(lines, reject) {
    for (var i = 0; i < lines.length; i += 1) {
      if (!reject(lines[i])) return lines[i];
    }
    return '';
  }

  function extractPhone(contactText) {
    var candidates = String(contactText || '').match(/(?:\+\s*)?\d[\d\s().-]{5,}\d/g) || [];
    for (var i = 0; i < candidates.length; i += 1) {
      var digits = candidates[i].replace(/[^\d]/g, '');
      if (digits.length >= 7 && digits.length <= 16) {
        return normalizePhone(candidates[i]);
      }
    }
    return '';
  }

  function findCell(cells, predicate, fallback) {
    for (var i = 0; i < cells.length; i += 1) {
      if (predicate(cells[i])) return cells[i];
    }
    return fallback || '';
  }

  function isContactCell(text) {
    if (/Lead\s*ID|表单\s*ID|Ad\s*ID|跟进人|重新转移/i.test(text)) return false;
    return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text) || Boolean(extractPhone(text));
  }

  function getCandidateRows() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('tbody tr, .ant-table-row'));
    rows = rows.filter(function (row) {
      var text = textOf(row);
      return /Lead\s*ID/i.test(text) && /20\d{2}[-/]\d{2}[-/]\d{2}/.test(text);
    });

    if (rows.length) return rows;

    var fallback = Array.prototype.slice.call(document.querySelectorAll('tr, [class*="row"], [class*="item"]'));
    return fallback.filter(function (row) {
      var text = textOf(row);
      return /Lead\s*ID/i.test(text) &&
        /20\d{2}[-/]\d{2}[-/]\d{2}/.test(text) &&
        (/@/.test(text) || /\+\d/.test(text));
    });
  }

  function parseRow(row) {
    var cells = Array.prototype.slice.call(row.children || []).map(textOf);
    var fullText = textOf(row);
    var firstCell = findCell(cells, function (cell) {
      return /Lead\s*ID/i.test(cell) && /20\d{2}[-/]\d{2}[-/]\d{2}/.test(cell);
    }, cells[0] || fullText);
    var contactCell = findCell(cells, isContactCell, '');
    var fbCell = findCell(cells, function (cell) {
      return /表单\s*ID\s*[:：]?\s*[0-9]+/.test(cell);
    }, fullText);
    var adCell = findCell(cells, function (cell) {
      return /Ad\s*ID\s*[:：]?\s*[0-9]+/i.test(cell);
    }, fullText);
    var firstLines = splitLines(firstCell);
    var fbLines = splitLines(fbCell);

    var leadId = matchFirst(fullText, /Lead\s*ID\s*[:：]?\s*([0-9]+)/i);
    var createTime = dateOnly(matchFirst(fullText, /(20\d{2}[-/]\d{2}[-/]\d{2}(?:\s+\d{2}:\d{2}:\d{2})?)/));
    var email = matchFirst(contactCell, /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i) ||
      matchFirst(fullText, /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i);
    var phone = extractPhone(contactCell);
    var customerName = pickFirstLine(firstLines, function (line) {
      return /Lead\s*ID/i.test(line) ||
        /20\d{2}[-/]\d{2}[-/]\d{2}/.test(line) ||
        /查看线索|详情|^[-–—]+$/.test(line);
    });
    var salesOwner = matchFirst(fullText, /跟进人\s*[:：]\s*([^\n]+)/);
    var formName = pickFirstLine(fbLines, function (line) {
      return /表单\s*ID|详情/.test(line);
    });
    var adId = matchFirst(adCell, /Ad\s*ID\s*[:：]?\s*([0-9]+)/i);

    return {
      'Lead ID': leadId,
      '创建时间': createTime,
      '客户姓名': customerName,
      '邮箱': email,
      '电话': phone,
      '国家': inferCountry(phone),
      '业务员': salesOwner,
      'FB表单名': formName,
      'Ad ID': adId,
      '来源': 'Xiaoman Facebook Lead',
      '成交状态': '',
      '成交金额': '',
      '成交币种': 'USD',
      '成交时间': '',
      '备注': ''
    };
  }

  function rowKey(row) {
    return row['Lead ID'] ||
      [row['邮箱'], row['电话'], row['客户姓名'], row['创建时间']].join('|');
  }

  function extractCurrentPage() {
    var rows = getCandidateRows().map(parseRow).filter(function (row) {
      return row['Lead ID'] || row['邮箱'] || row['电话'];
    });
    rows.forEach(function (row) {
      state.rows.set(rowKey(row), row);
    });
    return rows.length;
  }

  function currentSignature() {
    return getCandidateRows().map(function (row) {
      var parsed = parseRow(row);
      return rowKey(parsed);
    }).join('||');
  }

  function findNextButton() {
    var selectors = [
      '.ant-pagination-next:not(.ant-pagination-disabled) button',
      '.ant-pagination-next:not(.ant-pagination-disabled)',
      'li[title="下一页"]:not(.ant-pagination-disabled) button',
      'li[title="Next Page"]:not(.ant-pagination-disabled) button',
      'button[aria-label="Next Page"]',
      'button[aria-label="下一页"]'
    ];

    for (var i = 0; i < selectors.length; i += 1) {
      var node = document.querySelector(selectors[i]);
      if (node && !node.disabled && !/disabled/.test(node.className || '')) {
        return node;
      }
    }
    return null;
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  async function waitForPageChange(beforeSignature) {
    var started = Date.now();
    while (Date.now() - started < 8000) {
      await wait(500);
      if (currentSignature() && currentSignature() !== beforeSignature) return true;
    }
    return false;
  }

  async function exportAllPages() {
    if (state.running) return;
    state.running = true;
    setStatus('开始采集，请不要切换筛选条件...');

    var maxPages = Number(prompt('最多采集多少页？默认 ' + DEFAULT_MAX_PAGES + ' 页。', String(DEFAULT_MAX_PAGES)) || DEFAULT_MAX_PAGES);
    if (!Number.isFinite(maxPages) || maxPages <= 0) maxPages = DEFAULT_MAX_PAGES;

    for (var page = 1; page <= maxPages; page += 1) {
      var addedThisPage = extractCurrentPage();
      setStatus('已采集第 ' + page + ' 页，本页 ' + addedThisPage + ' 条，累计去重 ' + state.rows.size + ' 条。');

      var next = findNextButton();
      if (!next) break;

      var before = currentSignature();
      next.click();
      await waitForPageChange(before);
      await wait(500);
    }

    state.running = false;
    downloadExcel();
  }

  function exportCurrentPage() {
    var addedThisPage = extractCurrentPage();
    setStatus('当前页采集 ' + addedThisPage + ' 条，累计去重 ' + state.rows.size + ' 条。');
    downloadExcel();
  }

  function htmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function downloadExcel() {
    var rows = Array.from(state.rows.values());
    if (!rows.length) {
      setStatus('没有识别到可导出的 lead。请确认当前在 Facebook Lead 表单列表页。', true);
      return;
    }

    var table = [
      '<table border="1">',
      '<thead><tr>' + HEADERS.map(function (header) {
        return '<th>' + htmlEscape(header) + '</th>';
      }).join('') + '</tr></thead>',
      '<tbody>',
      rows.map(function (row) {
        return '<tr>' + HEADERS.map(function (header) {
          return '<td style="mso-number-format:\\@">' + htmlEscape(row[header] || '') + '</td>';
        }).join('') + '</tr>';
      }).join(''),
      '</tbody></table>'
    ].join('');

    var summary = buildSummaryHtml(rows);
    var html = [
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">',
      '<head><meta charset="UTF-8"></head><body>',
      '<h2>小满 Facebook Lead 导出</h2>',
      '<p>说明：Lead 信息自动采集；成交状态、成交金额、成交时间请在客户成交后补充。</p>',
      summary,
      table,
      '</body></html>'
    ].join('');

    var blob = new Blob(['\ufeff', html], {
      type: 'application/vnd.ms-excel;charset=utf-8'
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'xiaoman_facebook_leads_' + formatFileDate(new Date()) + '.xls';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus('已下载 Excel 文件，共 ' + rows.length + ' 条。');
  }

  function buildSummaryHtml(rows) {
    var byOwner = {};
    rows.forEach(function (row) {
      var owner = row['业务员'] || '未填写';
      byOwner[owner] = (byOwner[owner] || 0) + 1;
    });

    var ownerRows = Object.keys(byOwner).sort().map(function (owner) {
      return '<tr><td>' + htmlEscape(owner) + '</td><td>' + byOwner[owner] + '</td><td></td><td></td></tr>';
    }).join('');

    return [
      '<h3>按业务员汇总</h3>',
      '<table border="1">',
      '<tr><th>业务员</th><th>询盘数</th><th>成交数</th><th>成交金额合计</th></tr>',
      ownerRows,
      '</table><br>'
    ].join('');
  }

  function formatDateTime(date) {
    function pad(num) { return String(num).padStart(2, '0'); }
    return [
      date.getFullYear(),
      pad(date.getMonth() + 1),
      pad(date.getDate())
    ].join('-') + ' ' + [
      pad(date.getHours()),
      pad(date.getMinutes()),
      pad(date.getSeconds())
    ].join(':');
  }

  function formatFileDate(date) {
    return formatDateTime(date).replace(/[^\d]/g, '').slice(0, 14);
  }

  function setStatus(message, isError) {
    var status = document.getElementById(EXPORTER_ID + '_status');
    if (!status) return;
    status.textContent = message;
    status.style.color = isError ? '#b42318' : '#344054';
  }

  function show() {
    var existing = document.getElementById(EXPORTER_ID + '_panel');
    if (existing) {
      existing.style.display = 'block';
      return;
    }

    var panel = document.createElement('div');
    panel.id = EXPORTER_ID + '_panel';
    panel.style.cssText = [
      'position:fixed',
      'right:18px',
      'bottom:18px',
      'z-index:2147483647',
      'width:340px',
      'background:#fff',
      'border:1px solid #d0d5dd',
      'box-shadow:0 18px 48px rgba(16,24,40,.18)',
      'border-radius:12px',
      'padding:14px',
      'font-family:Arial,Microsoft YaHei,sans-serif',
      'color:#172033',
      'font-size:14px'
    ].join(';');
    panel.innerHTML = [
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">',
      '<strong>小满 Lead 导出器</strong>',
      '<button id="' + EXPORTER_ID + '_close" style="border:0;background:transparent;font-size:18px;cursor:pointer;">×</button>',
      '</div>',
      '<div id="' + EXPORTER_ID + '_status" style="line-height:1.5;margin-bottom:12px;color:#344054;">准备就绪。建议先设置好小满筛选条件，再开始采集。</div>',
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">',
      '<button id="' + EXPORTER_ID + '_all" style="background:#176b5b;color:white;border:0;border-radius:8px;padding:9px 12px;cursor:pointer;font-weight:700;">采集全部分页</button>',
      '<button id="' + EXPORTER_ID + '_current" style="background:#fff;color:#172033;border:1px solid #d0d5dd;border-radius:8px;padding:9px 12px;cursor:pointer;font-weight:700;">只导出当前页</button>',
      '</div>',
      '<div style="margin-top:10px;color:#667085;font-size:12px;">只读取当前小满页面，并下载到本机，不上传到外部服务。</div>'
    ].join('');

    document.body.appendChild(panel);
    document.getElementById(EXPORTER_ID + '_close').onclick = function () {
      panel.style.display = 'none';
    };
    document.getElementById(EXPORTER_ID + '_all').onclick = exportAllPages;
    document.getElementById(EXPORTER_ID + '_current').onclick = exportCurrentPage;
  }

  function destroy() {
    var panel = document.getElementById(EXPORTER_ID + '_panel');
    if (panel) panel.remove();
    if (window[EXPORTER_ID] && window[EXPORTER_ID].version === EXPORTER_VERSION) {
      delete window[EXPORTER_ID];
    }
  }

  window[EXPORTER_ID] = {
    version: EXPORTER_VERSION,
    show: show,
    destroy: destroy,
    extractCurrentPage: extractCurrentPage,
    downloadExcel: downloadExcel
  };
  show();
}());
