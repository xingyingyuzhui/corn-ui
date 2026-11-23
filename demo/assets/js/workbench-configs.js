/* Config-driven Playground definitions for Corn UI components.
   Each entry defines whitelisted controls and a DOM builder so previews and
   serialized HTML stay clean, escaped and free of preview-only attributes. */
(function (global) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function makeIcon(d, size) {
    var sz = String(size || 16);
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', sz);
    svg.setAttribute('height', sz);
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.5');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
    return svg;
  }
  function pick(val, list, fallback) {
    return list.indexOf(val) >= 0 ? val : fallback;
  }

  var configs = {
    button: {
      fields: [
        { name: 'variant', label: '变体', type: 'select', value: 'ink', options: [
          ['ink', 'ink 墨'], ['maize', 'maize 玉米黄'], ['husk', 'husk 苞叶'],
          ['soft', 'soft 灰底'], ['ghost', 'ghost 描边'], ['danger', 'danger 危险'],
          ['danger-solid', 'danger-solid 实底危险'], ['light', 'light 纸白（深底用）']
        ] },
        { name: 'size', label: '尺寸', type: 'select', value: 'default', options: [
          ['xs', 'xs'], ['sm', 'sm'], ['default', 'default'], ['lg', 'lg']
        ] },
        { name: 'state', label: '状态', type: 'select', value: 'normal', options: [
          ['normal', 'normal'], ['disabled', 'disabled'], ['busy', 'busy']
        ] },
        { name: 'as', label: '元素', type: 'select', value: 'button', options: [
          ['button', '<button> 按钮'], ['link', '<a> 链接按钮']
        ] },
        { name: 'icon', label: '图标', type: 'select', value: 'none', options: [
          ['none', '无图标'], ['lead', '图标 + 文字'], ['only', '纯图标按钮']
        ] },
        { name: 'label', label: '文字', type: 'text', value: '保存设置', maxLength: 24 }
      ],
      build: function (v) {
        var variant = pick(v.variant, ['ink', 'maize', 'husk', 'soft', 'ghost', 'danger', 'danger-solid', 'light'], 'ink');
        var sizeMap = { xs: 'corn-btn-xs', sm: 'corn-btn-sm', lg: 'corn-btn-lg' };
        var isLink = v.as === 'link';
        var node = document.createElement(isLink ? 'a' : 'button');
        if (isLink) node.setAttribute('href', '#action');
        else node.type = 'button';
        var label = v.label || '保存设置';

        if (v.icon === 'only') {
          node.className = 'corn-btn-icon' + (v.size === 'xs' || v.size === 'sm' ? ' ' + sizeMap[v.size] : '');
          node.setAttribute('aria-label', label);
          node.appendChild(makeIcon('M8 3v10M3 8h10'));
          if (v.state === 'busy') node.setAttribute('aria-busy', 'true');
          else if (v.state === 'disabled') {
            if (isLink) node.setAttribute('aria-disabled', 'true');
            else node.disabled = true;
          }
          return node;
        }

        node.className = 'corn-btn corn-btn-' + variant + (sizeMap[v.size] ? ' ' + sizeMap[v.size] : '');
        if (v.icon === 'lead') node.appendChild(makeIcon('M8 2v9m0 0 3.5-3.5M8 11 4.5 7.5M2.5 14h11'));
        if (v.state === 'busy') {
          node.setAttribute('aria-busy', 'true');
          node.appendChild(el('span', '', label));
        } else {
          node.appendChild(document.createTextNode(label));
          if (v.state === 'disabled') {
            if (isLink) node.setAttribute('aria-disabled', 'true');
            else node.disabled = true;
          }
        }
        return node;
      }
    },

    tag: {
      fields: [
        { name: 'tone', label: '语气', type: 'select', value: 'brand', options: [
          ['default', 'default 中性'], ['brand', 'brand 苞叶绿'],
          ['accent', 'accent 玉米黄'], ['danger', 'danger 危险'], ['solid', 'solid 实底']
        ] },
        { name: 'size', label: '尺寸', type: 'select', value: 'default', options: [
          ['default', 'default'], ['sm', 'sm 紧凑']
        ] },
        { name: 'dot', label: '状态点', type: 'select', value: 'dot', options: [
          ['none', '无状态点'], ['dot', '静态状态点'], ['live', '呼吸状态点 (live)']
        ] },
        { name: 'label', label: '文字', type: 'text', value: '运行中', maxLength: 20 }
      ],
      build: function (v) {
        var tone = pick(v.tone, ['default', 'brand', 'accent', 'danger', 'solid'], 'brand');
        var cls = ['corn-tag'];
        if (tone !== 'default') cls.push('corn-tag-' + tone);
        if (v.size === 'sm') cls.push('corn-tag-sm');
        if (v.dot === 'dot') cls.push('corn-tag-dot');
        if (v.dot === 'live') cls.push('corn-tag-dot', 'corn-tag-live');
        return el('span', cls.join(' '), v.label || '运行中');
      }
    },

    alert: {
      fields: [
        { name: 'tone', label: '语气', type: 'select', value: 'accent', options: [
          ['neutral', 'neutral 中性'], ['brand', 'brand 成功'],
          ['accent', 'accent 注意'], ['danger', 'danger 错误']
        ] },
        { name: 'dismissible', label: '可关闭', type: 'select', value: 'no', options: [
          ['no', '否'], ['yes', '是（data-corn-dismissible）']
        ] },
        { name: 'title', label: '标题', type: 'text', value: '今晚有霜冻风险', maxLength: 28 },
        { name: 'body', label: '说明', type: 'text', value: '预报最低 1°C，建议提前覆膜。', maxLength: 48 }
      ],
      build: function (v) {
        var tone = pick(v.tone, ['neutral', 'brand', 'accent', 'danger'], 'accent');
        var icons = {
          neutral: 'M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5ZM8 7.2v3.8M8 5h.01',
          brand: 'M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5ZM5.4 8.2 7.2 10l3.5-3.8',
          accent: 'M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5ZM8 4.8v3.9M8 11.2h.01',
          danger: 'M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5ZM5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6'
        };
        var roles = { neutral: 'note', brand: 'status', accent: 'note', danger: 'alert' };
        var cls = tone === 'neutral' ? 'corn-alert' : 'corn-alert corn-alert-' + tone;
        var box = el('div', cls);
        box.setAttribute('role', roles[tone]);
        if (v.dismissible === 'yes') box.setAttribute('data-corn-dismissible', '');
        var ic = el('span', 'corn-alert-icon');
        ic.setAttribute('aria-hidden', 'true');
        ic.appendChild(makeIcon(icons[tone], 15));
        box.appendChild(ic);
        box.appendChild(el('p', 'corn-alert-title', v.title || '提示'));
        if (v.dismissible === 'yes') {
          var close = el('button', 'corn-alert-close');
          close.type = 'button';
          close.setAttribute('data-corn-dismiss', '');
          close.setAttribute('aria-label', '关闭提示');
          close.appendChild(makeIcon('M4 4l8 8M12 4l-8 8', 14));
          box.appendChild(close);
        }
        if (v.body) box.appendChild(el('p', 'corn-alert-body', v.body));
        return box;
      }
    },

    progress: {
      fields: [
        { name: 'kind', label: '形态', type: 'select', value: 'bar', options: [
          ['bar', '确定进度条'], ['indeterminate', '不确定进度条'], ['spinner', 'Spinner 加载环']
        ] },
        { name: 'tone', label: '配色', type: 'select', value: 'brand', options: [
          ['brand', 'brand 苞叶绿'], ['accent', 'accent 玉米黄']
        ] },
        { name: 'size', label: 'Spinner 尺寸', type: 'select', value: 'default', options: [
          ['sm', 'sm (14px)'], ['default', 'default (20px)'], ['lg', 'lg (32px)']
        ] },
        { name: 'value', label: '进度值', type: 'range', value: '65', min: 0, max: 100, unit: '%' }
      ],
      build: function (v) {
        if (v.kind === 'spinner') {
          var sMap = { sm: ' corn-spinner-sm', lg: ' corn-spinner-lg' };
          var sp = el('span', 'corn-spinner' + (sMap[v.size] || ''));
          sp.setAttribute('role', 'status');
          sp.setAttribute('aria-label', '加载中');
          return sp;
        }
        var bar = el('progress', v.tone === 'accent' ? 'corn-progress corn-progress-accent' : 'corn-progress');
        if (v.kind === 'bar') {
          var num = Math.max(0, Math.min(100, parseInt(v.value, 10) || 0));
          bar.setAttribute('max', '100');
          bar.setAttribute('value', String(num));
          bar.setAttribute('aria-label', '完成进度');
          bar.textContent = num + '%';
        } else {
          bar.setAttribute('aria-label', '加载中');
        }
        return bar;
      }
    },

    card: {
      fields: [
        { name: 'kind', label: '容器层级', type: 'select', value: 'card', options: [
          ['card', 'card 浮起卡片'], ['link', 'a.corn-card 可点卡片'],
          ['panel', 'panel 平面分区'], ['well', 'well 虚线井']
        ] },
        { name: 'eyebrow', label: '眉标', type: 'text', value: 'Field · 07', maxLength: 20 },
        { name: 'title', label: '标题', type: 'text', value: '东坡 7 号地', maxLength: 24 },
        { name: 'desc', label: '说明', type: 'text', value: '土壤湿度 31%，预计 40 分钟后达到目标值。', maxLength: 56 },
        { name: 'footer', label: '页脚', type: 'select', value: 'no', options: [
          ['no', '无页脚'], ['yes', '带元数据页脚']
        ] }
      ],
      build: function (v) {
        var isLink = v.kind === 'link';
        var tag = isLink ? 'a' : (v.kind === 'card' ? 'article' : 'div');
        var base = v.kind === 'panel' ? 'corn-panel' : (v.kind === 'well' ? 'corn-well' : 'corn-card');
        var box = el(tag, base + ' corn-card-pad');
        if (isLink) box.setAttribute('href', '#field-07');
        if (v.eyebrow) box.appendChild(el('span', 'corn-eyebrow', v.eyebrow));
        if (v.title) box.appendChild(el('h3', 'corn-h3', v.title));
        if (v.desc) box.appendChild(el('p', 'corn-card-desc', v.desc));
        if (v.footer === 'yes') {
          var foot = el('div', 'corn-card-foot');
          foot.appendChild(el('span', 'corn-mono corn-text-sm corn-text-subtle', '更新于 09:42'));
          foot.appendChild(el('span', 'corn-arrow-link', '打开地块 →'));
          box.appendChild(foot);
        }
        return box;
      }
    },

    badge: {
      fields: [
        { name: 'tone', label: '语气', type: 'select', value: 'danger', options: [
          ['default', 'default'], ['accent', 'accent'], ['brand', 'brand'], ['danger', 'danger']
        ] },
        { name: 'mode', label: '形态', type: 'select', value: 'count', options: [
          ['count', '计数'], ['dot', '状态点']
        ] },
        { name: 'value', label: '内容', type: 'text', value: '9', maxLength: 8 }
      ],
      build: function (v) {
        var tone = pick(v.tone, ['default', 'accent', 'brand', 'danger'], 'danger');
        var cls = ['corn-badge'];
        if (tone !== 'default') cls.push('corn-badge-' + tone);
        if (v.mode === 'dot') cls.push('corn-badge-dot');
        var node = el('span', cls.join(' '), v.mode === 'dot' ? '' : (v.value || '9'));
        if (v.mode === 'dot') node.setAttribute('aria-label', '有新消息');
        return node;
      }
    },

    avatar: {
      fields: [
        { name: 'size', label: '尺寸', type: 'select', value: 'default', options: [
          ['sm', 'sm'], ['default', 'default'], ['lg', 'lg']
        ] },
        { name: 'shape', label: '形状', type: 'select', value: 'circle', options: [
          ['circle', '圆形'], ['square', '方形']
        ] },
        { name: 'label', label: '姓名/缩写', type: 'text', value: '玉米', maxLength: 6 }
      ],
      build: function (v) {
        var cls = ['corn-avatar'];
        if (v.size === 'sm' || v.size === 'lg') cls.push('corn-avatar-' + v.size);
        if (v.shape === 'square') cls.push('corn-avatar-square');
        var txt = v.label || '玉米';
        var node = el('span', cls.join(' '), txt);
        node.setAttribute('aria-label', txt);
        return node;
      }
    }
  };

  global.CornDemo = global.CornDemo || {};
  global.CornDemo.workbenches = configs;
})(window);
