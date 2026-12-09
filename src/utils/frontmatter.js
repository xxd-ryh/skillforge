/**
 * frontmatter —— SKILL.md frontmatter 解析（init 自检与 forge validate 共用）
 *
 * 支持 YAML 常见块标量：description: >- / | 等（跨行文本）。
 */

const FIELD_RE = /^([A-Za-z][\w-]*):\s*(.*)$/;
const BLOCK_SCALAR_RE = /^[>|][+-]?\d*$/;

/**
 * 解析文件开头的 frontmatter（--- ... --- 之间的内容）
 * @param {string} content
 * @returns {{ fields: Record<string,string>, raw: string } | null} 解析失败返回 null
 */
export function parseFrontmatter(content) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!match) return null;

  const lines = match[1].split(/\r?\n/);
  const fields = {};

  for (let i = 0; i < lines.length; i++) {
    const m = FIELD_RE.exec(lines[i]);
    if (!m) continue;

    const [, key, inlineValue] = m;

    // 块标量：值在后续缩进行（> 折叠为空格，| 保留换行）
    if (BLOCK_SCALAR_RE.test(inlineValue)) {
      const folded = inlineValue.startsWith('>');
      const collected = [];
      let j = i + 1;
      while (j < lines.length && (/^\s/.test(lines[j]) || lines[j].trim() === '')) {
        collected.push(lines[j].replace(/^\s{2}/, ''));
        j++;
      }
      // 去掉块尾空行
      while (collected.length && collected[collected.length - 1].trim() === '') collected.pop();
      fields[key] = folded ? collected.join(' ').trim() : collected.join('\n').trim();
      i = j - 1;
    } else {
      fields[key] = inlineValue.trim();
    }
  }

  return { fields, raw: match[1] };
}

export const REQUIRED_SKILL_FIELDS = ['name', 'description', 'version', 'author', 'tags'];
