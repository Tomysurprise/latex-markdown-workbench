export const examples = {
  A: '\\frac{a}{b} + \\sqrt{x^2+y^2}',
  B: '行内公式：$E=mc^2$\n\n块级公式：\n\n$$\n\\int_0^1 x^2\\,dx=\\frac{1}{3}\n$$',
  C: '行内：\\(a^2+b^2=c^2\\)\n\n块级：\n\n\\[\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n\\]',
  D: '\\begin{align}\na+b &= c \\\\\nx+y &= z\n\\end{align}',
  E: '\\begin{cases}\nx^2, & x \\ge 0 \\\\\n-x, & x < 0\n\\end{cases}',
  F: '\\begin{pmatrix}\na & b \\\\\nc & d\n\\end{pmatrix}',
  G: '\\newcommand{\\R}{\\mathbb{R}}\n\\newcommand{\\norm}[1]{\\left\\|#1\\right\\|}\n\n\\[\n\\norm{x} \\in \\R\n\\]',
  H: '\\begin{equation}\nE=mc^2\n\\label{eq:energy}\n\\end{equation}\n\n由公式 \\eqref{eq:energy} 可知……',
  I: '商品价格为 $50。\n\n数学公式为 $x^2+y^2=z^2$。\n\n转义符号为 \\$。',
  J: '\\section{Introduction}\n\nThis is an introduction.\n\n\\subsection{Mathematical Model}\n\nThe model is defined by:\n\n\\begin{equation}\nE=mc^2\n\\end{equation}\n\n\\begin{itemize}\n  \\item First item\n  \\item Second item\n\\end{itemize}',
  K: '\\unknowncustomcommand{x}',
}
