/**
 * BaD-2026: Задача-пазл — найдовший однорядний цифровий пазл.
 *
 * Запуск:  node puzzle.js source.txt
 * Потрібен лише Node.js (будь-яка сучасна версія), без залежностей і npm install.
 * Файл: фрагменти з цифр, розділені пробілами, переносами рядків, комами або ;.
 *
 * Ідея: кожен фрагмент — ребро орієнтованого графа з вершини «перші 2 цифри»
 * у вершину «останні 2 цифри». Ланцюжок фрагментів, де кінець одного збігається
 * з початком наступного, — це шлях, у якому кожне ребро використано не більше
 * одного разу. Шукаємо такий шлях із найбільшою кількістю ребер.
 *
 * Пошук: DFS з поверненням (backtracking) від кожної вершини з відсіканням:
 * якщо поточна довжина + верхня оцінка решти не перевищує рекорд, гілку
 * відкидаємо. Оцінка: з кожної вершини можна вийти не більше ніж
 * min(виходів, входів) разів серед досяжних невикористаних ребер.
 *
 * Джерело: підхід (граф + backtracking з відсіканням) і оптимізації
 * під час роботи консультувався з ШІ (Claude) щодо підходу.
 */

const fs = require('fs')

const inputFile = process.argv[2]
if (!inputFile) {
	console.error('Використання: node puzzle.js <файл з фрагментами>')
	process.exit(1)
}

let text
try {
	text = fs.readFileSync(inputFile, 'utf8')
} catch (error) {
	console.error(`Не вдалося прочитати файл "${inputFile}": ${error.message}`)
	process.exit(1)
}

const fragments = text
	.split(/[\s,;]+/)
	.map(s => s.trim())
	.filter(s => /^\d{2,}$/.test(s))

if (fragments.length === 0) {
	console.error('У файлі не знайдено жодного фрагмента.')
	process.exit(1)
}

const overlapLength = 2

const start = fragment => fragment.slice(0, overlapLength)
const end = fragment => fragment.slice(-overlapLength)

// Вершини (пари цифр) -> числа 0..N-1, щоб у пошуку працювати з масивами, а не рядками.
const vertexIds = new Map()
const vertexId = key => {
	if (!vertexIds.has(key)) vertexIds.set(key, vertexIds.size)
	return vertexIds.get(key)
}

const from = fragments.map(fragment => vertexId(start(fragment)))
const to = fragments.map(fragment => vertexId(end(fragment)))
const vertexCount = vertexIds.size

// adjacency[v] — індекси фрагментів, що починаються у вершині v.
const adjacency = Array.from({ length: vertexCount }, () => [])
fragments.forEach((_, i) => adjacency[from[i]].push(i))

const used = new Uint8Array(fragments.length)
const currentChain = []
let bestChain = []

const unusedOutDegree = vertex => {
	let count = 0
	for (const i of adjacency[vertex]) if (!used[i]) count++
	return count
}

// Робочі масиви для upperBound: створюються один раз і обнуляються після кожного виклику.
const seen = new Uint8Array(vertexCount)
const outCount = new Int32Array(vertexCount)
const inCount = new Int32Array(vertexCount)
const stack = new Int32Array(vertexCount)
const visited = new Int32Array(vertexCount)

// Максимум фрагментів, які ще можна додати до ланцюжка, що закінчується у vertex.
const upperBound = vertex => {
	let top = 0
	let visitedCount = 0
	stack[top++] = vertex
	seen[vertex] = 1
	visited[visitedCount++] = vertex
	while (top > 0) {
		const v = stack[--top]
		for (const i of adjacency[v]) {
			if (used[i]) continue
			const next = to[i]
			outCount[v]++
			inCount[next]++
			if (!seen[next]) {
				seen[next] = 1
				stack[top++] = next
				visited[visitedCount++] = next
			}
		}
	}
	let bound = 0
	for (let k = 0; k < visitedCount; k++) {
		const v = visited[k]
		const entries = inCount[v] + (v === vertex ? 1 : 0)
		bound += Math.min(outCount[v], entries)
		seen[v] = 0
		outCount[v] = 0
		inCount[v] = 0
	}
	return bound
}

// Повертає true, якщо використано всі фрагменти (кращого результату не буде).
const buildPuzzle = vertex => {
	if (currentChain.length > bestChain.length) {
		bestChain = currentChain.slice()
		if (bestChain.length === fragments.length) return true
	}

	if (currentChain.length + upperBound(vertex) <= bestChain.length) return false

	const candidates = adjacency[vertex].filter(i => !used[i])
	const degree = new Map(candidates.map(i => [i, unusedOutDegree(to[i])]))
	candidates.sort((a, b) => degree.get(b) - degree.get(a))

	// Фрагменти з однаковими початком і кінцем взаємозамінні: пробуємо лише один.
	const triedEnds = new Set()

	for (const i of candidates) {
		const next = to[i]
		if (triedEnds.has(next)) continue
		triedEnds.add(next)

		used[i] = 1
		currentChain.push(i)
		const done = buildPuzzle(next)
		currentChain.pop()
		used[i] = 0
		if (done) return true
	}
	return false
}

const starts = [...Array(vertexCount).keys()]
	.map(vertex => ({ vertex, bound: upperBound(vertex) }))
	.sort((a, b) => b.bound - a.bound)

for (const { vertex, bound } of starts) {
	if (bound <= bestChain.length) break
	if (buildPuzzle(vertex)) break
}

const chain = bestChain.map(i => fragments[i])
const result =
	chain[0] +
	chain
		.slice(1)
		.map(fragment => fragment.slice(overlapLength))
		.join('')

const verify = () => {
	if (new Set(bestChain).size !== bestChain.length)
		return 'ПОМИЛКА: фрагмент використано двічі'
	for (let k = 1; k < chain.length; k++) {
		if (end(chain[k - 1]) !== start(chain[k]))
			return `ПОМИЛКА: розрив між ${chain[k - 1]} і ${chain[k]}`
	}
	return 'OK (кожен фрагмент використано один раз, усі стики збігаються)'
}

console.log(`Фрагментів у файлі: ${fragments.length}`)
console.log(`Фрагментів у ланцюжку: ${chain.length}`)
console.log(`Довжина: ${result.length} цифр`)
console.log(`Перевірка: ${verify()}`)
console.log()
console.log(result)
