/**
 * copyTemplate —— 读取模板目录下所有 .ejs 文件，渲染变量后写出目标目录
 *
 * 约定：
 *   - 只处理 .ejs 文件，输出时去掉后缀（SKILL.md.ejs → SKILL.md）
 *   - 渲染失败立即抛错，由 init 统一捕获
 */
import path from 'node:path';
import fs from 'fs-extra';
import ejs from 'ejs';

export async function copyTemplate({ templateDir, targetDir, variables }) {
  const entries = await fs.readdir(templateDir);
  const written = [];

  for (const file of entries) {
    if (!file.endsWith('.ejs')) continue;

    const srcPath = path.join(templateDir, file);
    const raw = await fs.readFile(srcPath, 'utf-8');

    let rendered;
    try {
      rendered = ejs.render(raw, variables);
    } catch (err) {
      throw new Error(`模板渲染失败 (${file}): ${err.message}`);
    }

    const outputName = file.replace(/\.ejs$/, '');
    await fs.writeFile(path.join(targetDir, outputName), rendered, 'utf-8');
    written.push(outputName);
  }

  if (written.length === 0) {
    throw new Error(`模板目录为空: ${templateDir}`);
  }
  return written;
}
