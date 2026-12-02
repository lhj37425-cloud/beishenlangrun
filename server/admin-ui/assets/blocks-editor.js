'use strict';
/**
 * 新闻图文编辑器（design.md 8.3）。
 * window.BlocksEditor.mount(container, initialBlocks, {pickImage}) → { getBlocks }
 * 每块一张卡片；编辑器顶部和每个块下方都有插入条「＋文字」「＋图片」。
 */
(function () {
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function makeInsertBar(onText, onImage) {
    const bar = el('div', 'insert-bar');
    const bText = el('button', 'btn btn--small', '＋文字');
    bText.type = 'button';
    bText.addEventListener('click', onText);
    const bImage = el('button', 'btn btn--small', '＋图片');
    bImage.type = 'button';
    bImage.addEventListener('click', onImage);
    bar.append(bText, bImage);
    return bar;
  }

  function mount(container, initialBlocks, opts) {
    const blocks = Array.isArray(initialBlocks) ? initialBlocks.map((b) => ({ ...b })) : [];
    const root = el('div', 'blocks-editor');
    container.append(root);

    const render = () => {
      root.textContent = '';
      root.append(makeInsertBar(() => insertAfter(-1, { type: 'text', text: '' }), () => insertImageAfter(-1)));
      blocks.forEach((block, i) => {
        root.append(renderBlock(block, i));
        root.append(makeInsertBar(
          () => insertAfter(i, { type: 'text', text: '' }),
          () => insertImageAfter(i)
        ));
      });
    };

    const insertAfter = (index, block) => {
      blocks.splice(index + 1, 0, block);
      render();
    };

    const insertImageAfter = async (index) => {
      if (!opts || typeof opts.pickImage !== 'function') return;
      const picked = await opts.pickImage();
      if (!picked || !picked.url) return;
      insertAfter(index, { type: 'image', src: picked.url, caption: '' });
    };

    const renderBlock = (block, i) => {
      const card = el('div', 'block');
      if (block.type === 'image') card.classList.add('block--image');

      const body = el('div', 'body');
      if (block.type === 'text') {
        const ta = el('textarea');
        ta.value = block.text || '';
        ta.placeholder = '输入文字段落（换行 = 分段）';
        ta.addEventListener('input', () => { block.text = ta.value; });
        body.append(ta);
      } else {
        const img = el('img');
        img.src = block.src;
        img.alt = block.caption || '正文图片';
        body.append(img);
        const capWrap = el('div', 'caption');
        const cap = el('input');
        cap.type = 'text';
        cap.placeholder = '图片说明（可空）';
        cap.value = block.caption || '';
        cap.addEventListener('input', () => { block.caption = cap.value; });
        const change = el('button', 'btn btn--small', '更换图片');
        change.type = 'button';
        change.addEventListener('click', async () => {
          if (!opts || typeof opts.pickImage !== 'function') return;
          const picked = await opts.pickImage();
          if (picked && picked.url) {
            block.src = picked.url;
            render();
          }
        });
        capWrap.append(cap, change);
        body.append(capWrap);
      }

      const ops = el('div', 'ops');
      const up = el('button', 'btn btn--small', '↑');
      up.type = 'button';
      up.disabled = i === 0;
      up.addEventListener('click', () => {
        if (i === 0) return;
        const [b] = blocks.splice(i, 1);
        blocks.splice(i - 1, 0, b);
        render();
      });
      const down = el('button', 'btn btn--small', '↓');
      down.type = 'button';
      down.disabled = i === blocks.length - 1;
      down.addEventListener('click', () => {
        if (i === blocks.length - 1) return;
        const [b] = blocks.splice(i, 1);
        blocks.splice(i + 1, 0, b);
        render();
      });
      const del = el('button', 'btn btn--small btn--danger', '✕');
      del.type = 'button';
      del.addEventListener('click', () => {
        blocks.splice(i, 1);
        render();
      });
      ops.append(up, down, del);

      card.append(body, ops);
      return card;
    };

    render();

    return {
      /** 按 DOM 顺序返回块数组（丢弃空文字块）。 */
      getBlocks() {
        return blocks
          .filter((b) => !(b.type === 'text' && !String(b.text || '').trim()))
          .map((b) => b.type === 'text'
            ? { type: 'text', text: b.text }
            : { type: 'image', src: b.src, caption: String(b.caption || '').trim() });
      }
    };
  }

  window.BlocksEditor = { mount };
})();
