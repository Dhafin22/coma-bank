
/* ============================================================
   COMA AI — LOCAL MARKDOWN RENDERER
   Vanilla JavaScript | Tanpa CDN
   ============================================================ */

(function () {
    'use strict';

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    function renderInlineMarkdown(value) {
        let html = escapeHTML(value);
        const codeParts = [];

        html = html.replace(/`([^`\n]+)`/g, (_, code) => {
            const token = `COMAAICODE${codeParts.length}TOKEN`;
            codeParts.push(`<code>${code}</code>`);
            return token;
        });

        html = html.replace(
            /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
            (_, label, url) =>
                `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
        );

        html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');
        html = html.replace(/~~(.+?)~~/g, '<del>$1</del>');

        html = html.replace(
            /(^|[^*])\*([^*\n]+)\*(?!\*)/g,
            '$1<em>$2</em>'
        );

        html = html.replace(
            /(^|[^_])_([^_\n]+)_(?!_)/g,
            '$1<em>$2</em>'
        );

        return html.replace(
            /COMAAICODE(\d+)TOKEN/g,
            (_, index) => codeParts[Number(index)] || ''
        );
    }

    function splitTableRow(line) {
        let source = line.trim();

        if (source.startsWith('|')) source = source.slice(1);
        if (source.endsWith('|')) source = source.slice(0, -1);

        const cells = [];
        let cell = '';
        let escaped = false;

        for (const character of source) {
            if (character === '|' && !escaped) {
                cells.push(cell.trim());
                cell = '';
                continue;
            }

            if (character === '|' && escaped) {
                cell = cell.slice(0, -1) + '|';
                escaped = false;
                continue;
            }

            cell += character;
            escaped = character === '\\' && !escaped;

            if (character !== '\\') escaped = false;
        }

        cells.push(cell.trim());
        return cells;
    }

    function isTableDivider(cells) {
        return cells.length > 0 &&
            cells.every(cell => /^:?-{3,}:?$/.test(cell));
    }

    function renderTable(rows) {
        const headers = rows[0] || [];
        const body = rows.slice(1);

        if (!headers.length) return '';

        let html =
            '<div class="coma-ai-table-wrap"><table><thead><tr>';

        for (const header of headers) {
            html += `<th>${renderInlineMarkdown(header)}</th>`;
        }

        html += '</tr></thead><tbody>';

        for (const row of body) {
            html += '<tr>';

            for (let index = 0; index < headers.length; index++) {
                html += `<td>${renderInlineMarkdown(row[index] || '')}</td>`;
            }

            html += '</tr>';
        }

        return html + '</tbody></table></div>';
    }

    function renderComaAIMarkdown(markdown) {
        const lines = String(markdown ?? '')
            .replace(/\r\n?/g, '\n')
            .split('\n');

        const blocks = [];
        let index = 0;

        while (index < lines.length) {
            const line = lines[index];

            if (!line.trim()) {
                index++;
                continue;
            }

            // CODE BLOCK
            const fence = line.match(/^\s*```([\w.+-]*)\s*$/);

            if (fence) {
                const language = fence[1];
                const code = [];

                index++;

                while (
                    index < lines.length &&
                    !/^\s*```\s*$/.test(lines[index])
                ) {
                    code.push(lines[index]);
                    index++;
                }

                if (index < lines.length) index++;

                const languageClass = language
                    ? ` class="language-${escapeHTML(language)}"`
                    : '';

                blocks.push(
                    `<pre><code${languageClass}>${escapeHTML(code.join('\n'))}</code></pre>`
                );

                continue;
            }

            // HEADING
            const heading = line.match(
                /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/
            );

            if (heading) {
                const level = heading[1].length;

                blocks.push(
                    `<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`
                );

                index++;
                continue;
            }

            // HORIZONTAL RULE
            if (/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
                blocks.push('<hr>');
                index++;
                continue;
            }

            // MARKDOWN TABLE
            if (
                line.includes('|') &&
                index + 1 < lines.length &&
                lines[index + 1].includes('|')
            ) {
                const headers = splitTableRow(line);
                const divider = splitTableRow(lines[index + 1]);

                if (
                    headers.length === divider.length &&
                    isTableDivider(divider)
                ) {
                    const rows = [headers];
                    index += 2;

                    while (
                        index < lines.length &&
                        lines[index].includes('|') &&
                        lines[index].trim()
                    ) {
                        rows.push(splitTableRow(lines[index]));
                        index++;
                    }

                    blocks.push(renderTable(rows));
                    continue;
                }
            }

            // BLOCKQUOTE
            if (/^\s*>/.test(line)) {
                const quotes = [];

                while (index < lines.length && /^\s*>/.test(lines[index])) {
                    quotes.push(
                        lines[index].replace(/^\s*>\s?/, '')
                    );
                    index++;
                }

                blocks.push(
                    `<blockquote>${quotes.map(renderInlineMarkdown).join('<br>')}</blockquote>`
                );

                continue;
            }

            // UNORDERED LIST
            if (/^\s*[-*+]\s+/.test(line)) {
                const items = [];

                while (
                    index < lines.length &&
                    /^\s*[-*+]\s+/.test(lines[index])
                ) {
                    items.push(
                        lines[index].replace(/^\s*[-*+]\s+/, '')
                    );
                    index++;
                }

                blocks.push(
                    `<ul>${items.map(item =>
                        `<li>${renderInlineMarkdown(item)}</li>`
                    ).join('')}</ul>`
                );

                continue;
            }

            // ORDERED LIST
            if (/^\s*\d+[.)]\s+/.test(line)) {
                const items = [];

                while (
                    index < lines.length &&
                    /^\s*\d+[.)]\s+/.test(lines[index])
                ) {
                    items.push(
                        lines[index].replace(/^\s*\d+[.)]\s+/, '')
                    );
                    index++;
                }

                blocks.push(
                    `<ol>${items.map(item =>
                        `<li>${renderInlineMarkdown(item)}</li>`
                    ).join('')}</ol>`
                );

                continue;
            }

            // NORMAL PARAGRAPH
            const paragraph = [];

            while (
                index < lines.length &&
                lines[index].trim() &&
                !/^\s{0,3}(#{1,6}\s|```|[-*+]\s|\d+[.)]\s|>)/.test(lines[index])
            ) {
                paragraph.push(lines[index]);
                index++;
            }

            if (paragraph.length) {
                blocks.push(
                    `<p>${paragraph.map(renderInlineMarkdown).join('<br>')}</p>`
                );
            }
        }

        return blocks.join('\n');
    }

    // Copy teks Markdown asli, bukan HTML hasil render.
    async function copyComaAIMarkdown(messageIndex, button) {
        try {
            const message = COMA_AI_MESSAGES[messageIndex];

            if (!message || message.role !== 'assistant') {
                throw new Error('Pesan tidak ditemukan.');
            }

            const source = message.content;

            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(source);
            } else {
                const field = document.createElement('textarea');

                field.value = source;
                field.style.position = 'fixed';
                field.style.opacity = '0';

                document.body.appendChild(field);
                field.select();

                const copied = document.execCommand('copy');
                field.remove();

                if (!copied) throw new Error('Clipboard tidak tersedia.');
            }

            button.textContent = '✅ Tersalin';
            button.disabled = true;

            setTimeout(() => {
                button.textContent = '📋 Salin';
                button.disabled = false;
            }, 1600);

        } catch (error) {
            console.error('COMA AI copy error:', error);
            button.textContent = 'Gagal menyalin';
        }
    }

    // Styling Markdown.
    function installStyles() {
        if (document.getElementById('coma-ai-markdown-local-style')) return;

        const style = document.createElement('style');
        style.id = 'coma-ai-markdown-local-style';

        style.textContent = `
            .coma-ai-markdown {
                white-space:normal;
                overflow-wrap:anywhere;
            }

            .coma-ai-markdown p {
                margin:0 0 10px;
            }

            .coma-ai-markdown p:last-child {
                margin-bottom:0;
            }

            .coma-ai-markdown h1,
            .coma-ai-markdown h2,
            .coma-ai-markdown h3,
            .coma-ai-markdown h4 {
                margin:16px 0 8px;
                line-height:1.35;
                font-weight:750;
            }

            .coma-ai-markdown h1 { font-size:1.35em; }
            .coma-ai-markdown h2 { font-size:1.22em; }
            .coma-ai-markdown h3 { font-size:1.1em; }

            .coma-ai-markdown ul,
            .coma-ai-markdown ol {
                margin:8px 0 12px;
                padding-left:24px;
            }

            .coma-ai-markdown li {
                margin:4px 0;
            }

            .coma-ai-markdown blockquote {
                margin:10px 0;
                padding:3px 0 3px 12px;
                border-left:3px solid #9BB7E8;
                color:#596579;
            }

            .coma-ai-markdown .coma-ai-table-wrap {
                max-width:100%;
                overflow-x:auto;
                margin:12px 0;
                border:1px solid #E5EAF2;
                border-radius:10px;
            }

            .coma-ai-markdown table {
                width:100%;
                border-collapse:collapse;
                font-size:.94em;
            }

            .coma-ai-markdown th,
            .coma-ai-markdown td {
                padding:9px 11px;
                text-align:left;
                vertical-align:top;
                border-bottom:1px solid #E5EAF2;
            }

            .coma-ai-markdown th {
                background:#F3F6FC;
                font-weight:700;
            }

            .coma-ai-markdown pre {
                max-width:100%;
                overflow:auto;
                margin:10px 0;
                padding:13px;
                border-radius:10px;
                background:#101B31;
                color:#F4F7FC;
                white-space:pre;
            }

            .coma-ai-markdown pre code {
                padding:0;
                background:transparent;
                color:inherit;
            }

            .coma-ai-markdown code {
                padding:2px 5px;
                border-radius:5px;
                background:#EDF1F7;
                color:#26364F;
                font-family:monospace;
                font-size:.92em;
            }

            .coma-ai-markdown hr {
                border:0;
                border-top:1px solid #E5EAF2;
                margin:14px 0;
            }

            .coma-ai-markdown a {
                color:#2563EB;
                text-decoration:underline;
            }

            .coma-ai-copy {
                display:block;
                margin-top:10px;
                padding:5px 0;
                border:0;
                background:transparent;
                color:#7B8492;
                font-size:11px;
                font-weight:600;
                font-family:inherit;
                cursor:pointer;
            }

            .coma-ai-copy:hover {
                color:#2563EB;
            }
        `;

        document.head.appendChild(style);
    }

    window.renderComaAIMarkdown = renderComaAIMarkdown;
    window.copyComaAIMarkdown = copyComaAIMarkdown;

    installStyles();
})();
