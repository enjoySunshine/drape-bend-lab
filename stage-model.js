'use strict';

/*
 * Pure stage model for the side-drape bend overlay.
 *
 * The browser page and the deterministic asset builder share this file.
 * It has no Node-only dependency, so the same projector / SVG markup can be
 * exercised by Mocha and included directly by index.html.
 */
(function (root, factory) {
  var api = factory()
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api
  } else {
    root.DrapeStageModel = api
  }
}(typeof window !== 'undefined' ? window : this, function () {
  var COLORS = {
    background: '#fff8ec',
    plot: '#fffdf8',
    grid: '#eadfcc',
    axis: '#9ca3af',
    source: '#64748b',
    controlPolygon: '#aab6c6',
    target: '#16a34a',
    coarse: '#d97706',
    coarseFill: '#f59e0b',
    coarseInk: '#451a03',
    coarseCallout: '#92400e',
    fine: '#0d9488',
    fineFill: '#14b8a6',
    fineInk: '#0f3d3a',
    text: '#1f2937',
    labelHalo: '#fff8ec'
  }

  var VIEW = {
    width: 1040,
    height: 640,
    plot: { x: 84, y: 58, width: 760, height: 500 },
    xMin: 0,
    xMax: 22,
    yMin: 0,
    yMax: 20
  }

  function xyOf (point) {
    if (Array.isArray(point)) return { x: point[0], y: point[1] }
    return { x: point.x, y: point.y }
  }

  function flatToPoints (flat) {
    var points = []
    for (var i = 0; i + 1 < flat.length; i += 2) {
      points.push({ x: flat[i], y: flat[i + 1], index: i / 2 })
    }
    return points
  }

  function pointKey (point) {
    return point.x + '|' + point.y
  }

  /*
   * Classify the two flat point columns against each other using exact
   * numeric equality.  The deliberately unrounded endpoint
   * 8.000000000000004 is therefore treated as its own preserved value.
   */
  function classifyOverlay (coarseFlat, fineFlat) {
    var coarse = flatToPoints(coarseFlat)
    var fine = flatToPoints(fineFlat)
    var coarseByKey = {}
    var fineByKey = {}
    var stationMap = {}
    var stations = []

    coarse.forEach(function (point) {
      coarseByKey[pointKey(point)] = true
    })
    fine.forEach(function (point) {
      fineByKey[pointKey(point)] = true
    })

    coarse.forEach(function (point) {
      point.role = fineByKey[pointKey(point)] ? 'shared' : 'coarse-only'
      addStation(point, '0.35')
    })
    fine.forEach(function (point) {
      point.role = coarseByKey[pointKey(point)] ? 'shared' : 'fine-only'
      addStation(point, '0.31')
    })

    var shared = coarse.filter(function (point) { return point.role === 'shared' })
    var coarseOnly = coarse.filter(function (point) { return point.role === 'coarse-only' })
    var fineOnly = fine.filter(function (point) { return point.role === 'fine-only' })

    function addStation (point, layer) {
      var key = pointKey(point)
      if (!stationMap[key]) {
        stationMap[key] = { x: point.x, y: point.y, members: [] }
        stations.push(stationMap[key])
      }
      if (stationMap[key].members.indexOf(layer) === -1) {
        stationMap[key].members.push(layer)
      }
    }

    return {
      coarse: coarse,
      fine: fine,
      shared: shared,
      coarseOnly: coarseOnly,
      fineOnly: fineOnly,
      stations: stations
    }
  }

  function createProjector (view) {
    var v = view || VIEW
    var scaleX = v.plot.width / (v.xMax - v.xMin)
    var scaleY = v.plot.height / (v.yMax - v.yMin)
    var scale = Math.min(scaleX, scaleY)
    var usedWidth = (v.xMax - v.xMin) * scale
    var usedHeight = (v.yMax - v.yMin) * scale
    var originX = v.plot.x + (v.plot.width - usedWidth) / 2
    var originY = v.plot.y + (v.plot.height - usedHeight) / 2

    function project (point) {
      var p = xyOf(point)
      return {
        x: originX + (p.x - v.xMin) * scale,
        y: originY + (v.yMax - p.y) * scale
      }
    }

    project.scale = scale
    project.originX = originX
    project.originY = originY
    return project
  }

  function svgNumber (value) {
    if (typeof value !== 'number' || !isFinite(value)) return '0'
    return String(Math.round(value * 1000) / 1000)
  }

  function escapeXml (value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function projectedPair (point, project) {
    var q = project(point)
    return svgNumber(q.x) + ' ' + svgNumber(q.y)
  }

  function linePath (points, project) {
    return points.map(function (point, index) {
      return (index === 0 ? 'M' : 'L') + projectedPair(point, project)
    }).join(' ')
  }

  /*
   * A cubicToQuad flat array is:
   * [p0x,p0y, q0cx,q0cy,q0x,q0y, q1cx,q1cy,q1x,q1y, ...]
   * Each pair in the flattened column is a station marker; this helper also
   * reconstructs the actual quadratic Q paths for the optional curve layer.
   */
  function quadraticPath (flat, project) {
    var points = flatToPoints(flat)
    if (!points.length) return ''
    var d = 'M' + projectedPair(points[0], project)
    var segmentCount = (flat.length - 2) / 4
    for (var i = 0; i < segmentCount; i++) {
      var control = points[2 * i + 1]
      var end = points[2 * i + 2]
      d += ' Q' + projectedPair(control, project) + ' ' + projectedPair(end, project)
    }
    return d
  }

  function svgStyle () {
    return [
      '.db-grid-line{stroke:' + COLORS.grid + ';stroke-width:1}',
      '.db-axis{stroke:' + COLORS.axis + ';stroke-width:1.6}',
      '.db-tick{font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:#6b7280}',
      '.db-axis-title{font:700 13px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#4b5563}',
      '.db-target-line{stroke:' + COLORS.target + ';stroke-width:1.7;stroke-dasharray:7 5;opacity:.78}',
      '.db-target-label{font:700 12px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#15803d}',
      '.db-control-polygon{fill:none;stroke:' + COLORS.controlPolygon + ';stroke-width:1.7;stroke-dasharray:6 5}',
      '.db-source-curve{fill:none;stroke:' + COLORS.source + ';stroke-width:3.2;opacity:.52}',
      '.db-control-label{font:700 12px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#475569}',
      '.db-point-label{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;paint-order:stroke;stroke:' + COLORS.labelHalo + ';stroke-width:4px;stroke-linejoin:round}',
      '.db-marker-number{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;pointer-events:none}',
      '.db-callout-title{font:800 13px system-ui,-apple-system,"Segoe UI",sans-serif}',
      '.db-callout-body{font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
      '.db-legend-text{font:600 13px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#374151}'
    ].join('\n')
  }

  function markerMarkup (point, options, project) {
    var q = project(point)
    var title = options.layerLabel + ' 第 ' + (point.index + 1) + ' 处：' +
      String(point.x) + '、' + String(point.y) + '（' + point.role + '）'
    var shape = options.shape === 'diamond'
      ? '<path d="M0,-9 L9,0 L0,9 L-9,0 Z" fill="' + options.fill +
        '" stroke="' + options.stroke + '" stroke-width="2.5"/>'
      : '<circle r="10" fill="' + options.fill + '" stroke="' + options.stroke + '" stroke-width="2.5"/>'

    var number = '<text class="db-marker-number" x="0" y="3.7" text-anchor="middle" ' +
      'font-size="10.5" font-weight="800" fill="' + options.numberColor + '">' +
      (point.index + 1) + '</text>'

    var label = ''
    if (options.showLabel === true) {
      var anchor = options.labelAnchor || 'start'
      label = '<text class="db-point-label db-label" x="' + (options.labelDx || 13) +
        '" y="' + (options.labelDy || -13) + '" text-anchor="' + anchor +
        '" font-size="12" font-weight="800" fill="' + options.textColor + '">' +
        escapeXml(options.shortLabel + '·' + (point.index + 1)) + '</text>'
    }

    var ring = options.lockRing
      ? '<circle class="db-lock-ring" r="12" fill="none" stroke="' + COLORS.coarseCallout +
        '" stroke-width="2" opacity=".65">' +
        '<animate attributeName="r" values="10;19;10" dur="2.4s" repeatCount="indefinite"/>' +
        '<animate attributeName="opacity" values=".7;.15;.7" dur="2.4s" repeatCount="indefinite"/>' +
        '</circle>'
      : ''

    return '<g class="db-marker db-marker-' + options.shape + '" transform="translate(' +
      svgNumber(q.x) + ' ' + svgNumber(q.y) + ')"><title>' + escapeXml(title) + '</title>' +
      ring + shape + number + label + '</g>'
  }

  function renderPointLayer (key, layer, options, project) {
    var points = layer.points
    var dLine = linePath(points, project)
    var dQuad = quadraticPath(layer.flat, project)
    var markup = [
      '<g id="layer-' + key + '" data-layer="' + key + '">',
      '<path class="db-quad db-quad-' + key + '" d="' + dQuad + '" fill="none" ' +
        'stroke="' + options.color + '" stroke-width="2" opacity="0.22"/>',
      '<path d="' + dLine + '" fill="none" stroke="#ffffff" stroke-width="9" ' +
        'stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>',
      '<path class="db-station-line" d="' + dLine + '" fill="none" stroke="' + options.color +
        '" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"' +
        (options.dash ? ' stroke-dasharray="' + options.dash + '"' : '') + '/>'
    ]

    points.forEach(function (point) {
      var markerOptions = options.markerOptions ? options.markerOptions(point) : {}
      // Sequence numbers stay inside markers; prose coordinates live in the
      // callouts and the HTML ledgers, avoiding a forest of overlapping labels.
      markerOptions.showLabel = false
      markup.push(markerMarkup(point, Object.assign({
        layerLabel: options.layerLabel,
        shortLabel: options.shortLabel,
        shape: options.shape,
        fill: options.fill,
        stroke: options.stroke,
        numberColor: options.numberColor,
        textColor: options.textColor
      }, markerOptions), project))
    })

    markup.push('</g>')
    return markup.join('')
  }

  function callout (x, y, width, height, title, body, stroke, titleColor) {
    var bodyLines = Array.isArray(body) ? body : [body]
    var bodyMarkup = bodyLines.map(function (line, index) {
      return '<text class="db-callout-body" x="' + (x + 14) + '" y="' + (y + 46 + index * 18) +
        '" fill="#3f3f46">' + escapeXml(line) + '</text>'
    }).join('')
    return '<g class="db-callout">' +
      '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height +
        '" rx="12" fill="#ffffff" opacity="0.96" stroke="' + stroke + '" stroke-width="1.6"/>' +
      '<text class="db-callout-title" x="' + (x + 14) + '" y="' + (y + 24) +
        '" fill="' + titleColor + '">' + escapeXml(title) + '</text>' +
      bodyMarkup +
      '</g>'
  }

  function renderStageSvg (data) {
    data = data || {}
    var source = data.source || {
      p1: [2, 10], c1: [6, 2], c2: [14, 18], p2: [20, 8]
    }
    var layers = data.layers || {}
    var coarseFlat = layers.coarse ? layers.coarse.flat : []
    var fineFlat = layers.fine ? layers.fine.flat : []
    var overlay = classifyOverlay(coarseFlat, fineFlat)
    var project = createProjector(VIEW)
    var out = []

    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VIEW.width + ' ' + VIEW.height +
      '" width="' + VIEW.width + '" height="' + VIEW.height + '" role="img" ' +
      'aria-labelledby="db-svg-title db-svg-desc" style="display:block;width:100%;height:auto">')
    out.push('<title id="db-svg-title">侧幕弯 0.35 五处与 0.31 九处同时叠台</title>')
    out.push('<desc id="db-svg-desc">琥珀色为误差 0.35 的五处落点，青绿色为误差 0.31 的九处落点；' +
      '16.801420896391537、13.330965172680772 仅属于 0.35，终点竖保留 8.000000000000004。</desc>')
    out.push('<style>' + svgStyle() + '</style>')
    out.push('<rect x="0" y="0" width="' + VIEW.width + '" height="' + VIEW.height +
      '" fill="' + COLORS.background + '"/>')
    out.push('<rect x="' + VIEW.plot.x + '" y="' + VIEW.plot.y +
      '" width="' + VIEW.plot.width + '" height="' + VIEW.plot.height +
      '" rx="18" fill="' + COLORS.plot + '" stroke="#e6dcc8" stroke-width="1.5"/>')

    /* Grid and ticks. */
    out.push('<g id="db-grid">')
    var tick
    for (var x = 0; x <= 22; x += 2) {
      var topX = project([x, VIEW.yMax])
      var bottomX = project([x, VIEW.yMin])
      out.push('<line class="db-grid-line" x1="' + svgNumber(topX.x) + '" y1="' + svgNumber(topX.y) +
        '" x2="' + svgNumber(bottomX.x) + '" y2="' + svgNumber(bottomX.y) + '"/>')
      if (x >= 2 && x <= 20) {
        out.push('<text class="db-tick" x="' + svgNumber(bottomX.x) + '" y="' +
          svgNumber(bottomX.y + 23) + '" text-anchor="middle">' + x + '</text>')
      }
    }
    for (var y = 0; y <= 20; y += 2) {
      var leftY = project([VIEW.xMin, y])
      var rightY = project([VIEW.xMax, y])
      out.push('<line class="db-grid-line" x1="' + svgNumber(leftY.x) + '" y1="' + svgNumber(leftY.y) +
        '" x2="' + svgNumber(rightY.x) + '" y2="' + svgNumber(rightY.y) + '"/>')
      out.push('<text class="db-tick" x="' + svgNumber(leftY.x - 11) + '" y="' + svgNumber(leftY.y + 4) +
        '" text-anchor="end">' + y + '</text>')
    }
    var axisX1 = project([0, 0])
    var axisX2 = project([22, 0])
    var axisY1 = project([0, 0])
    var axisY2 = project([0, 20])
    out.push('<line class="db-axis" x1="' + svgNumber(axisX1.x) + '" y1="' + svgNumber(axisX1.y) +
      '" x2="' + svgNumber(axisX2.x) + '" y2="' + svgNumber(axisX2.y) + '"/>')
    out.push('<line class="db-axis" x1="' + svgNumber(axisY1.x) + '" y1="' + svgNumber(axisY1.y) +
      '" x2="' + svgNumber(axisY2.x) + '" y2="' + svgNumber(axisY2.y) + '"/>')
    out.push('<text class="db-axis-title" x="' + svgNumber(axisX2.x + 8) + '" y="' + svgNumber(axisX2.y + 5) +
      '">横 x</text>')
    out.push('<text class="db-axis-title" x="' + svgNumber(axisY2.x - 8) + '" y="' + svgNumber(axisY2.y - 10) +
      '" text-anchor="end">竖 y（向上）</text>')
    out.push('</g>')

    /* Exact target height 8; the floating-point excess is numerically too
       small to draw at this scale and is preserved in labels/tables/data. */
    var targetLeft = project([0, 8])
    var targetRight = project([22, 8])
    out.push('<g id="db-target-height">')
    out.push('<line class="db-target-line" x1="' + svgNumber(targetLeft.x) + '" y1="' + svgNumber(targetLeft.y) +
      '" x2="' + svgNumber(targetRight.x) + '" y2="' + svgNumber(targetRight.y) + '"/>')
    out.push('<text class="db-target-label db-label" x="' + svgNumber(targetLeft.x + 10) +
      '" y="' + svgNumber(targetLeft.y - 8) + '">目标竖 = 8（尾差保留）</text>')
    out.push('</g>')

    /* Original cubic and its control polygon. */
    var p1 = project(source.p1)
    var c1 = project(source.c1)
    var c2 = project(source.c2)
    var p2 = project(source.p2)
    out.push('<g id="layer-source">')
    out.push('<path class="db-control-polygon" d="M' + projectedPair(source.p1, project) +
      ' L' + projectedPair(source.c1, project) + ' L' + projectedPair(source.c2, project) +
      ' L' + projectedPair(source.p2, project) + '"/>')
    out.push('<path class="db-source-curve" d="M' + projectedPair(source.p1, project) +
      ' C' + projectedPair(source.c1, project) + ' ' + projectedPair(source.c2, project) +
      ' ' + projectedPair(source.p2, project) + '"/>')
    ;[
      { point: source.c1, q: c1, label: '前控制点 (6,2)', dx: 0, dy: 28, anchor: 'middle' },
      { point: source.c2, q: c2, label: '后控制点 (14,18)', dx: 0, dy: -16, anchor: 'middle' }
    ].forEach(function (item) {
      out.push('<g><title>' + escapeXml(item.label) + '</title>' +
        '<rect x="' + svgNumber(item.q.x - 5) + '" y="' + svgNumber(item.q.y - 5) +
        '" width="10" height="10" fill="#ffffff" stroke="' + COLORS.source + '" stroke-width="2"/>' +
        '<text class="db-control-label db-label" x="' + svgNumber(item.q.x + item.dx) +
        '" y="' + svgNumber(item.q.y + item.dy) + '" text-anchor="' + item.anchor + '">' +
        escapeXml(item.label) + '</text></g>')
    })
    out.push('</g>')

    /* 0.35 coarse overlay: five stations. */
    out.push(renderPointLayer('coarse', {
      points: overlay.coarse,
      flat: coarseFlat
    }, {
      layerLabel: '误差 0.35',
      shortLabel: '0.35',
      shape: 'circle',
      color: COLORS.coarse,
      fill: COLORS.coarseFill,
      stroke: COLORS.coarseInk,
      numberColor: COLORS.coarseInk,
      textColor: COLORS.coarseCallout,
      dash: '',
      markerOptions: function (point) {
        if (point.index === 0 || point.index === 2 || point.index === 4) {
          return { labelDx: 13, labelDy: -13, labelAnchor: 'start' }
        }
        if (point.index === 1) {
          return { labelDx: -13, labelDy: 25, labelAnchor: 'end' }
        }
        return { showLabel: false, lockRing: point.index === 3 }
      }
    }, project))

    /* 0.31 fine overlay: nine stations. */
    out.push(renderPointLayer('fine', {
      points: overlay.fine,
      flat: fineFlat
    }, {
      layerLabel: '误差 0.31',
      shortLabel: '0.31',
      shape: 'diamond',
      color: COLORS.fine,
      fill: COLORS.fineFill,
      stroke: COLORS.fineInk,
      numberColor: '#ffffff',
      textColor: COLORS.fineInk,
      dash: '12 7',
      markerOptions: function (point) {
        if (point.role === 'shared') {
          return { labelDx: -14, labelDy: 26, labelAnchor: 'end' }
        }
        var configs = [
          null,
          { labelDx: -12, labelDy: -12, labelAnchor: 'end' },
          { labelDx: 0, labelDy: -17, labelAnchor: 'middle' },
          { labelDx: 13, labelDy: -12, labelAnchor: 'start' },
          null,
          { labelDx: -12, labelDy: 25, labelAnchor: 'end' },
          { labelDx: 0, labelDy: -17, labelAnchor: 'middle' },
          { labelDx: 13, labelDy: 25, labelAnchor: 'start' },
          null
        ]
        return configs[point.index] || { labelDx: 13, labelDy: -13 }
      }
    }, project))

    /* Top-layer callouts for the narrative invariants and key stations. */
    var special = project([16.801420896391537, 13.330965172680772])
    var endpoint = project([20, 8.000000000000004])
    var startPoint = project(source.p1)
    var coarseSecond = project(overlay.coarse[1])
    var sharedMiddle = project(overlay.shared[1])

    out.push('<g id="db-annotations">')

    // Start label sits in the left margin with a short leader.
    out.push('<line x1="178" y1="326" x2="' + svgNumber(startPoint.x - 10) + '" y2="' +
      svgNumber(startPoint.y + 8) + '" stroke="#1f2937" stroke-width="1.5" opacity="0.45"/>')
    out.push('<text class="db-point-label db-label" x="96" y="337" font-size="13" font-weight="850" fill="#1f2937">起点 (2, 10)</text>')

    // The coarse-only second station is shared with 0.32 but replaced by the
    // fine opening trio in the requested 0.35 + 0.31 overlay.
    out.push('<line x1="' + svgNumber(coarseSecond.x - 8) + '" y1="' + svgNumber(coarseSecond.y + 10) +
      '" x2="250" y2="438" stroke="' + COLORS.coarse + '" stroke-width="1.6" opacity="0.7"/>')
    out.push('<text class="db-point-label db-label" x="190" y="448" font-size="12.5" font-weight="850" fill="' +
      COLORS.coarseCallout + '">松档独有 · 第 2 处</text>')
    out.push('<text class="db-callout-body db-label" x="190" y="467" fill="#7c2d12">3.867613930927693, 6.264772138144617</text>')

    // Shared middle station.
    out.push('<line x1="405" y1="298" x2="' + svgNumber(sharedMiddle.x - 8) + '" y2="' +
      svgNumber(sharedMiddle.y - 8) + '" stroke="#374151" stroke-width="1.4" opacity="0.45"/>')
    out.push('<text class="db-point-label db-label" x="350" y="292" font-size="12.5" font-weight="850" fill="#374151">两档共点 D</text>')

    // Group captions for the two replaced runs.
    out.push('<text class="db-point-label db-label" x="300" y="333" font-size="12.5" font-weight="850" fill="' +
      COLORS.fineInk + '">紧档开头三站（#2–#4）</text>')
    out.push('<text class="db-point-label db-label" x="492" y="236" font-size="12.5" font-weight="850" fill="' +
      COLORS.fineInk + '">紧档后半三站（#6–#8）</text>')

    // The coarse-only 16.801... station gets the explicit "stops here" callout.
    out.push('<line x1="' + svgNumber(special.x - 4) + '" y1="' + svgNumber(special.y - 12) +
      '" x2="580" y2="202" stroke="' + COLORS.coarse + '" stroke-width="1.8"/>')
    out.push(callout(250, 120, 330, 82,
      '松档第 4 处 · 只留在 0.35',
      ['16.801420896391537,', '13.330965172680772 · 停'],
      COLORS.coarse, COLORS.coarseCallout))

    // Endpoint excess is wrapped into the callout so it remains verbatim and
    // cannot overflow the stage.
    out.push('<line x1="' + svgNumber(endpoint.x + 8) + '" y1="' + svgNumber(endpoint.y + 6) +
      '" x2="700" y2="392" stroke="#15803d" stroke-width="1.8"/>')
    out.push(callout(700, 374, 326, 82,
      '终点竖原样保留：8.000000000000004',
      ['8.000000000000004 − 8 =', '3.552713678800501e-15'],
      COLORS.target, '#166534'))
    out.push('</g>')

    /* In-SVG legend, useful for the standalone generated SVG asset. */
    out.push('<g id="db-legend">')
    out.push('<rect x="760" y="58" width="256" height="150" rx="14" fill="#ffffff" opacity="0.95" stroke="#e2d5bf" stroke-width="1.2"/>')
    out.push('<text x="778" y="83" font-size="14" font-weight="800" fill="' + COLORS.text + '">叠台图例</text>')
    out.push('<line x1="778" y1="107" x2="818" y2="107" stroke="' + COLORS.coarse + '" stroke-width="4.5" stroke-linecap="round"/>')
    out.push('<circle cx="798" cy="107" r="8" fill="' + COLORS.coarseFill + '" stroke="' + COLORS.coarseInk + '" stroke-width="2"/>')
    out.push('<text class="db-legend-text" x="830" y="112">0.35 松档 · 5 处 / 10 数</text>')
    out.push('<line x1="778" y1="135" x2="818" y2="135" stroke="' + COLORS.fine + '" stroke-width="4.5" stroke-dasharray="10 6" stroke-linecap="round"/>')
    out.push('<path d="M798,125 L808,135 L798,145 L788,135 Z" fill="' + COLORS.fineFill + '" stroke="' + COLORS.fineInk + '" stroke-width="2"/>')
    out.push('<text class="db-legend-text" x="830" y="140">0.31 紧档 · 9 处 / 18 数</text>')
    out.push('<line x1="778" y1="163" x2="818" y2="163" stroke="' + COLORS.source + '" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/>')
    out.push('<text class="db-legend-text" x="830" y="168">原始三次侧幕弯</text>')
    out.push('<text class="db-legend-text" x="778" y="192">标记内数字为各档点列序号</text>')
    out.push('</g>')

    out.push('</svg>')
    return out.join('\n')
  }

  return {
    COLORS: COLORS,
    VIEW: VIEW,
    flatToPoints: flatToPoints,
    classifyOverlay: classifyOverlay,
    createProjector: createProjector,
    linePath: linePath,
    quadraticPath: quadraticPath,
    renderStageSvg: renderStageSvg
  }
}))
