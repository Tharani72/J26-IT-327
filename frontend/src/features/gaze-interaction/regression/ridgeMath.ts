export interface RidgeParameters {
  readonly means: readonly number[]; readonly scales: readonly number[]; readonly constant: readonly boolean[]
  readonly coefficientsX: readonly number[]; readonly coefficientsY: readonly number[]
  readonly interceptX: number; readonly interceptY: number
}
/** Independently authored Householder least squares, two RHS; no Gram matrix or inversion. */
function qrSolve(matrix: number[][], rhs: number[][]): number[][] {
  const rows = matrix.length, columns = matrix[0].length
  for (let column = 0; column < columns; column++) {
    let norm = 0
    for (let row = column; row < rows; row++) norm = Math.hypot(norm, matrix[row][column])
    if (!(norm > 0) || !Number.isFinite(norm)) throw new Error('numerical-factorization-failure')
    const diagonal = matrix[column][column] >= 0 ? -norm : norm
    const reflector = Array.from({ length: rows - column }, (_, offset) => matrix[column + offset][column])
    reflector[0] -= diagonal
    let length = 0
    for (const value of reflector) length = Math.hypot(length, value)
    for (let index = 0; index < reflector.length; index++) reflector[index] /= length
    for (let next = column; next < columns; next++) {
      let dot = 0
      for (let offset = 0; offset < reflector.length; offset++) dot += reflector[offset] * matrix[column + offset][next]
      for (let offset = 0; offset < reflector.length; offset++) matrix[column + offset][next] -= 2 * reflector[offset] * dot
    }
    for (let output = 0; output < 2; output++) {
      let dot = 0
      for (let offset = 0; offset < reflector.length; offset++) dot += reflector[offset] * rhs[column + offset][output]
      for (let offset = 0; offset < reflector.length; offset++) rhs[column + offset][output] -= 2 * reflector[offset] * dot
    }
    matrix[column][column] = diagonal
  }
  const solution = Array.from({ length: columns }, () => [0, 0])
  for (let row = columns - 1; row >= 0; row--) for (let output = 0; output < 2; output++) {
    let value = rhs[row][output]
    for (let next = row + 1; next < columns; next++) value -= matrix[row][next] * solution[next][output]
    solution[row][output] = value / matrix[row][row]
    if (!Number.isFinite(solution[row][output])) throw new Error('nonfinite-coefficients')
  }
  return solution
}
/** Objective per output: mean squared residual + lambda * ||standardized slopes||². Intercept unpenalized. */
export function fitStandardizedRidge(inputs: readonly (readonly number[])[], labels: readonly (readonly number[])[], lambda: number): RidgeParameters {
  const count = inputs.length, dimension = inputs[0]?.length ?? 0
  if (!Number.isFinite(lambda) || lambda <= 0) throw new Error('regularization-must-be-positive-finite')
  if (count < 2 || dimension < 1 || labels.length !== count) throw new Error('insufficient-or-invalid-matrix-shape')
  if (inputs.some(row => row.length !== dimension || !row.every(Number.isFinite))
    || labels.some(row => row.length !== 2 || !row.every(Number.isFinite))) throw new Error('nonfinite-or-incompatible-training-input')
  const means = Array(dimension).fill(0), sums = Array(dimension).fill(0), outputMeans = [0, 0]
  inputs.forEach((row, index) => {
    row.forEach((value, column) => { const delta = value - means[column]; means[column] += delta / (index + 1); sums[column] += delta * (value - means[column]) })
    for (let output = 0; output < 2; output++) outputMeans[output] += (labels[index][output] - outputMeans[output]) / (index + 1)
  })
  const deviations = sums.map(value => Math.sqrt(Math.max(0, value / count)))
  if (![...means, ...deviations, ...outputMeans].every(Number.isFinite)) throw new Error('training-statistics-overflow')
  const constant = deviations.map((value, index) => value <= 1e-12 * Math.max(1, Math.abs(means[index])))
  if (constant.every(Boolean)) throw new Error('degenerate-all-features-constant')
  const scales = deviations.map((value, index) => constant[index] ? 1 : value)
  const matrix = inputs.map(row => row.map((value, index) => constant[index] ? 0 : (value - means[index]) / scales[index]))
  const rhs = labels.map(row => row.map((value, index) => value - outputMeans[index]))
  const penalty = Math.sqrt(count * lambda)
  if (!Number.isFinite(penalty) || penalty === 0) throw new Error('regularization-outside-numerical-range')
  for (let column = 0; column < dimension; column++) { matrix.push(Array.from({ length: dimension }, (_, index) => index === column ? penalty : 0)); rhs.push([0, 0]) }
  const slopes = qrSolve(matrix, rhs)
  return Object.freeze({ means: Object.freeze(means), scales: Object.freeze(scales), constant: Object.freeze(constant),
    coefficientsX: Object.freeze(slopes.map(row => row[0])), coefficientsY: Object.freeze(slopes.map(row => row[1])), interceptX: outputMeans[0], interceptY: outputMeans[1] })
}
export function predictVector(parameters: RidgeParameters, vector: readonly number[]) {
  const dimension = parameters.means.length
  if (vector.length !== dimension || !vector.every(Number.isFinite)
    || [parameters.scales, parameters.constant, parameters.coefficientsX, parameters.coefficientsY].some(values => values.length !== dimension)
    || ![...parameters.means, ...parameters.scales, ...parameters.coefficientsX, ...parameters.coefficientsY, parameters.interceptX, parameters.interceptY].every(Number.isFinite)
    || parameters.scales.some(value => value <= 0)) throw new Error('invalid-prediction-vector-or-parameters')
  let x = parameters.interceptX, y = parameters.interceptY
  vector.forEach((value, index) => {
    const standardized = parameters.constant[index] ? 0 : (value - parameters.means[index]) / parameters.scales[index]
    x += standardized * parameters.coefficientsX[index]; y += standardized * parameters.coefficientsY[index]
  })
  if (![x, y].every(Number.isFinite)) throw new Error('nonfinite-prediction')
  return Object.freeze({ x, y })
}
