export interface Entry { en: string; zh: string; template: string; fallback?: string; display?: boolean }
const item = (en: string, zh: string, template: string, fallback?: string, display?: boolean): Entry => ({ en, zh, template, fallback, display })
export const library = [
  { en: 'Greek letters', zh: '希腊字母', entries: 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'.split(' ').map(name => item(name, name, '\\' + name)) },
  { en: 'Fractions', zh: '分数', entries: [item('Fraction', '分式', '\\frac{§}{b}', 'a'), item('Binomial', '二项式', '\\binom{§}{k}', 'n')] },
  { en: 'Radicals', zh: '根式', entries: [item('Square root', '平方根', '\\sqrt{§}', 'x'), item('Nth root', 'n 次方根', '\\sqrt[n]{§}', 'x')] },
  { en: 'Scripts', zh: '上下标', entries: [item('Superscript', '上标', 'x^{§}', '2'), item('Subscript', '下标', 'x_{§}', 'i'), item('Both scripts', '上下标', 'x_{i}^{§}', '2')] },
  { en: 'Sums and products', zh: '求和与连乘', entries: [item('Sum', '求和', '\\sum_{i=1}^{n} §', 'a_i'), item('Product', '连乘', '\\prod_{i=1}^{n} §', 'a_i')] },
  { en: 'Integrals', zh: '积分', entries: [item('Integral', '定积分', '\\int_a^b §\\,dx', 'f(x)'), item('Double integral', '二重积分', '\\iint_D §\\,dx\\,dy', 'f(x,y)'), item('Contour integral', '围道积分', '\\oint_C §\\,dz', 'f(z)'), item('Triple integral', '三重积分', '\\iiint_V §\\,dV', 'f')] },
  { en: 'Limits', zh: '极限', entries: [item('Limit', '极限', '\\lim_{x\\to 0} §', 'f(x)'), item('Limit at infinity', '无穷远极限', '\\lim_{n\\to\\infty} §', 'a_n')] },
  { en: 'Matrices', zh: '矩阵', entries: ['matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix'].map(name => item(name, name, '\\begin{' + name + '}\n§ & b \\\\\nc & d\n\\end{' + name + '}', 'a', true)) },
  { en: 'Cases', zh: '分段函数', entries: [item('Piecewise function', '分段定义', '\\begin{cases}\n§ & x\\ge 0 \\\\\n-x & x<0\n\\end{cases}', 'x', true)] },
  { en: 'Relations', zh: '关系符号', entries: [item('Less or equal', '小于等于', '\\leq'), item('Greater or equal', '大于等于', '\\geq'), item('Not equal', '不等', '\\neq'), item('Equivalent', '等价', '\\equiv'), item('Approximately equal', '约等于', '\\approx'), item('Proportional', '成正比', '\\propto')] },
  { en: 'Operators', zh: '二元运算符', entries: [item('Times', '乘', '\\times'), item('Division', '除', '\\div'), item('Plus minus', '正负', '\\pm'), item('Dot product', '点乘', '\\cdot'), item('Direct sum', '直和', '\\oplus'), item('Tensor product', '张量积', '\\otimes')] },
  { en: 'Arrows', zh: '箭头', entries: [item('Right arrow', '右箭头', '\\rightarrow'), item('Left arrow', '左箭头', '\\leftarrow'), item('Map', '映射', '\\mapsto'), item('Implies', '蕴含', '\\Rightarrow'), item('If and only if', '当且仅当', '\\Leftrightarrow')] },
  { en: 'Sets', zh: '集合符号', entries: [item('Element', '属于', '\\in'), item('Not an element', '不属于', '\\notin'), item('Subset', '子集', '\\subseteq'), item('Intersection', '交集', '\\cap'), item('Union', '并集', '\\cup'), item('Empty set', '空集', '\\varnothing')] },
  { en: 'Logic', zh: '逻辑符号', entries: [item('For all', '全称量词', '\\forall'), item('Exists', '存在量词', '\\exists'), item('Negation', '否定', '\\neg'), item('And', '且', '\\land'), item('Or', '或', '\\lor')] },
  { en: 'Derivatives and vectors', zh: '微分与向量', entries: [item('Derivative', '导数', '\\frac{d§}{dx}', 'f'), item('Partial derivative', '偏导数', '\\frac{\\partial §}{\\partial x}', 'f'), item('Vector', '向量', '\\vec{§}', 'v'), item('Gradient', '梯度', '\\nabla §', 'f')] },
  { en: 'Delimiters', zh: '括号与定界符', entries: [item('Parentheses', '圆括号', '\\left(§\\right)', 'x'), item('Brackets', '方括号', '\\left[§\\right]', 'x'), item('Absolute value', '绝对值', '\\left|§\\right|', 'x'), item('Norm', '范数', '\\left\\lVert §\\right\\rVert', 'x')] },
  { en: 'Structures', zh: '常用结构', entries: [item('Aligned equations', '对齐公式', '\\begin{aligned}\n§ &= b \\\\\nc &= d\n\\end{aligned}', 'a', true), item('Labeled equation', '带标签的公式', '\\begin{equation}\n§\n\\label{eq:example}\n\\end{equation}', 'E=mc^2', true), item('Infinity', '无穷', '\\infty'), item('Ellipsis', '省略号', '\\ldots')] },
]
