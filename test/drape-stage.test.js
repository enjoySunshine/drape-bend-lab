'use strict'

var assert = require('assert')
var fs = require('fs')
var path = require('path')
var vm = require('vm')

var cubicToQuad = require('../index')
var model = require('../stage-model')
var builder = require('../scripts/build-stage')

var ROOT = path.join(__dirname, '..')

var COARSE_035 = [
  2, 10,
  3.867613930927693, 6.264772138144617,
  9.608121571108661, 9.401013092572192,
  16.801420896391537, 13.330965172680772,
  20, 8.000000000000004
]

var MIDDLE_032 = [
  2, 10,
  3.867613930927693, 6.264772138144617,
  9.608121571108661, 9.401013092572192,
  13.119614616543233, 11.319465081590419,
  14.889469782286547, 11.4015914627847,
  17.875897801356047, 11.540170331073263,
  20, 8.000000000000004
]

var FINE_031 = [
  2, 10,
  3.2498713550911913, 7.500257289817618,
  5.379079161963032, 7.684985051669011,
  6.672545530811178, 7.79720479207021,
  9.608121571108661, 9.401013092572192,
  13.119614616543233, 11.319465081590419,
  14.889469782286547, 11.4015914627847,
  17.875897801356047, 11.540170331073263,
  20, 8.000000000000004
]

function read (relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8')
}

function codeBlockById (html, id) {
  var pattern = new RegExp('<code id="' + id + '"[^>]*>([\\s\\S]*?)</code>')
  var match = html.match(pattern)
  assert.ok(match, 'missing <code id="' + id + '">')
  return match[1].trim()
}

describe('side drape bend stage exact columns', function () {
  it('reproduces the 0.35 / 0.32 / 0.31 point columns from the cubic input', function () {
    var args = [2, 10, 6, 2, 14, 18, 20, 8]
    assert.deepStrictEqual(cubicToQuad.apply(null, args.concat([1])), COARSE_035)
    assert.deepStrictEqual(cubicToQuad.apply(null, args.concat([0.5])), COARSE_035)
    assert.deepStrictEqual(cubicToQuad.apply(null, args.concat([0.35])), COARSE_035)
    assert.deepStrictEqual(cubicToQuad.apply(null, args.concat([0.32])), MIDDLE_032)
    assert.deepStrictEqual(cubicToQuad.apply(null, args.concat([0.31])), FINE_031)
  })

  it('keeps the endpoint floating-point excess at the end of every column', function () {
    assert.strictEqual(COARSE_035[COARSE_035.length - 1], 8.000000000000004)
    assert.strictEqual(FINE_031[FINE_031.length - 1], 8.000000000000004)
    assert.strictEqual(COARSE_035[COARSE_035.length - 1] - 8, 3.552713678800501e-15)
    assert.strictEqual(FINE_031[FINE_031.length - 1] - 8, 3.552713678800501e-15)
    assert.strictEqual(COARSE_035.length, 10)
    assert.strictEqual(MIDDLE_032.length, 14)
    assert.strictEqual(FINE_031.length, 18)
  })

  it('locks the replacement relationships between the three thresholds', function () {
    // 0.35 and 0.32 keep the first three stations: start, B, and D.
    assert.deepStrictEqual(MIDDLE_032.slice(0, 6), COARSE_035.slice(0, 6))

    // From D onward, 0.31 reuses the complete 0.32 tail: D, H1, H2, H3, end.
    assert.deepStrictEqual(FINE_031.slice(8), MIDDLE_032.slice(4))

    // The coarse-only E station is replaced in both tighter columns.
    assert.ok(!MIDDLE_032.includes(16.801420896391537))
    assert.ok(!FINE_031.includes(16.801420896391537))

    // Each tightening step adds exactly four flat numbers / two stations.
    assert.strictEqual(MIDDLE_032.length - COARSE_035.length, 4)
    assert.strictEqual(FINE_031.length - MIDDLE_032.length, 4)
  })
})

describe('stage overlay model', function () {
  var overlay = model.classifyOverlay(COARSE_035, FINE_031)

  it('counts five coarse and nine fine station occurrences', function () {
    assert.strictEqual(overlay.coarse.length, 5)
    assert.strictEqual(overlay.fine.length, 9)
    assert.strictEqual(overlay.shared.length, 3)
    assert.strictEqual(overlay.coarseOnly.length, 2)
    assert.strictEqual(overlay.fineOnly.length, 6)
    assert.strictEqual(overlay.stations.length, 11)
  })

  it('identifies the exact shared and layer-only coordinates', function () {
    assert.deepStrictEqual(overlay.shared.map(function (p) { return [p.x, p.y] }), [
      [2, 10],
      [9.608121571108661, 9.401013092572192],
      [20, 8.000000000000004]
    ])
    assert.deepStrictEqual(overlay.coarseOnly.map(function (p) { return [p.x, p.y] }), [
      [3.867613930927693, 6.264772138144617],
      [16.801420896391537, 13.330965172680772]
    ])
    assert.deepStrictEqual(overlay.fineOnly.map(function (p) { return [p.x, p.y] }), [
      [3.2498713550911913, 7.500257289817618],
      [5.379079161963032, 7.684985051669011],
      [6.672545530811178, 7.79720479207021],
      [13.119614616543233, 11.319465081590419],
      [14.889469782286547, 11.4015914627847],
      [17.875897801356047, 11.540170331073263]
    ])

    var special = overlay.coarseOnly[1]
    assert.strictEqual(special.x, 16.801420896391537)
    assert.strictEqual(special.y, 13.330965172680772)
    assert.strictEqual(overlay.fine.some(function (p) {
      return p.x === special.x && p.y === special.y
    }), false)
  })

  it('projects with equal x/y scale and reconstructs polyline and Q paths', function () {
    var project = model.createProjector()
    var endpoint = project([20, 8])
    assert.strictEqual(project.scale, Math.min(
      model.VIEW.plot.width / (model.VIEW.xMax - model.VIEW.xMin),
      model.VIEW.plot.height / (model.VIEW.yMax - model.VIEW.yMin)
    ))
    assert.ok(Math.abs(endpoint.y - (model.VIEW.plot.y + (model.VIEW.yMax - 8) * project.scale)) < 1e-9)

    var points = model.flatToPoints(COARSE_035)
    var polyline = model.linePath(points, project)
    assert.ok(polyline.startsWith('M'))
    assert.strictEqual((polyline.match(/L/g) || []).length, 4)

    var quad = model.quadraticPath(COARSE_035, project)
    assert.ok(quad.startsWith('M'))
    assert.strictEqual((quad.match(/Q/g) || []).length, 2)
  })

  it('renders all required layers and exact invariant text into SVG', function () {
    var data = builder.buildStageData()
    var svg = model.renderStageSvg(data)
    ;[
      '<svg xmlns="http://www.w3.org/2000/svg"',
      'id="layer-source"',
      'id="layer-coarse"',
      'id="layer-fine"',
      'id="db-annotations"',
      '0.35 松档 · 5 处 / 10 数',
      '0.31 紧档 · 9 处 / 18 数',
      '16.801420896391537',
      '13.330965172680772',
      '8.000000000000004',
      '3.552713678800501e-15',
      '只留在 0.35'
    ].forEach(function (marker) {
      assert.ok(svg.includes(marker), 'SVG should contain ' + marker)
    })
  })
})

describe('generated stage assets and page wiring', function () {
  it('keeps JSON, browser data, and SVG assets identical to a fresh build', function () {
    var data = builder.buildStageData()

    var jsonOnDisk = JSON.parse(read(path.relative(ROOT, builder.paths.dataJson)))
    assert.deepStrictEqual(jsonOnDisk, data)

    var context = {}
    vm.createContext(context)
    vm.runInContext(read(path.relative(ROOT, builder.paths.dataJs)), context, {
      filename: 'drape-stage-data.js'
    })
    assert.strictEqual(
      JSON.stringify(context.DRAPE_STAGE_DATA),
      JSON.stringify(data)
    )

    var svgOnDisk = read(path.relative(ROOT, builder.paths.stageSvg))
    var expectedSvg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      model.renderStageSvg(data) + '\n'
    assert.strictEqual(svgOnDisk, expectedSvg)
  })

  it('wires index.html to the shared model, generated data, static SVG, and behaviour', function () {
    var html = read('index.html')
    ;[
      '<html lang="zh-CN">',
      'src="stage-model.js"',
      'src="assets/drape-stage-data.js"',
      'src="stage.js"',
      'src="assets/drape-stage.svg"',
      'id="stage-svg-host"',
      'id="static-stage"',
      'id="toggle-coarse"',
      'id="toggle-fine"',
      'id="toggle-source"',
      'id="toggle-quad"',
      'id="toggle-labels"',
      'id="table-coarse-body"',
      'id="table-fine-body"',
      'id="verification-line"',
      '16.801420896391537, 13.330965172680772',
      '8.000000000000004',
      '3.552713678800501e-15'
    ].forEach(function (marker) {
      assert.ok(html.includes(marker), 'index.html should contain ' + marker)
    })

    assert.strictEqual(codeBlockById(html, 'flat-coarse'), COARSE_035.join(', '))
    assert.strictEqual(codeBlockById(html, 'flat-fine'), FINE_031.join(', '))
  })

  it('contains syntactically valid browser stage scripts', function () {
    new vm.Script(read('stage-model.js'), { filename: 'stage-model.js' })
    new vm.Script(read('stage.js'), { filename: 'stage.js' })
    new vm.Script(read('scripts/build-stage.js'), { filename: 'build-stage.js' })
  })
})
