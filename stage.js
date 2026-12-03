'use strict';

/*
 * stage.js — behaviour for the drape-bend overlay page.
 *
 * The SVG itself is produced by the shared, testable DrapeStageModel.
 * This file wires the layer switches, fills the exact coordinate ledgers and
 * exposes a small inspection handle for scripted checks.
 */
(function () {
  var MODEL = window.DrapeStageModel
  var DATA = window.DRAPE_STAGE_DATA

  function byId (id) {
    return document.getElementById(id)
  }

  function roleLabel (role) {
    if (role === 'shared') return '两档共有'
    if (role === 'coarse-only') return '仅 0.35'
    return '仅 0.31'
  }

  function fillPointTable (tbodyId, points) {
    var tbody = byId(tbodyId)
    if (!tbody) return
    tbody.innerHTML = points.map(function (point) {
      return '<tr class="role-' + point.role + '" data-index="' + point.index + '">' +
        '<td class="cell-index">' + (point.index + 1) + '</td>' +
        '<td class="num">' + String(point.x) + '</td>' +
        '<td class="num">' + String(point.y) + '</td>' +
        '<td><span class="tag tag-' + point.role + '">' + roleLabel(point.role) + '</span></td>' +
        '</tr>'
    }).join('')
  }

  function fillFlatCode (id, flat) {
    var node = byId(id)
    if (node) node.textContent = flat.join(', ')
  }

  function setGroupVisibility (svg, groupId, visible) {
    var group = svg.querySelector('#' + groupId)
    if (group) group.style.display = visible ? '' : 'none'
  }

  function wireControls (svg) {
    function bind (controlId, handler) {
      var control = byId(controlId)
      if (!control) return
      control.addEventListener('change', function () {
        handler(control.checked)
      })
    }

    bind('toggle-coarse', function (checked) {
      setGroupVisibility(svg, 'layer-coarse', checked)
    })
    bind('toggle-fine', function (checked) {
      setGroupVisibility(svg, 'layer-fine', checked)
    })
    bind('toggle-source', function (checked) {
      setGroupVisibility(svg, 'layer-source', checked)
      setGroupVisibility(svg, 'db-target-height', checked)
    })
    bind('toggle-quad', function (checked) {
      svg.classList.toggle('hide-quad', !checked)
    })
    bind('toggle-labels', function (checked) {
      svg.classList.toggle('hide-labels', !checked)
    })
  }

  function renderVerification () {
    var line = byId('verification-line')
    if (!line || !DATA) return
    var inv = DATA.invariants
    var expectedDelta = 3.552713678800501e-15
    var ok = inv.coarseNumberCount === 10 &&
      inv.coarsePointCount === 5 &&
      inv.middleNumberCount === 14 &&
      inv.middlePointCount === 7 &&
      inv.fineNumberCount === 18 &&
      inv.finePointCount === 9 &&
      inv.endpointY === 8.000000000000004 &&
      inv.endpointDelta === expectedDelta &&
      inv.specialCoarseOnlyPresentInFine === false &&
      Array.isArray(inv.specialCoarseOnly) &&
      inv.specialCoarseOnly[0] === 16.801420896391537 &&
      inv.specialCoarseOnly[1] === 13.330965172680772

    line.className = 'verify-line ' + (ok ? 'ok' : 'warn')
    line.textContent = ok
      ? '✓ 叠台校验通过：0.35 为 10 个数 / 5 处，0.31 为 18 个数 / 9 处；' +
        '终点竖停在 8.000000000000004（尾差 ' + String(expectedDelta) + '）；' +
        '16.801420896391537、13.330965172680772 只留在 0.35。'
      : '⚠ 叠台数据校验未通过，请重新运行 node scripts/build-stage.js。'
  }

  function boot () {
    var host = byId('stage-svg-host')
    var fallback = byId('static-stage')

    if (!MODEL || !DATA) {
      if (host) {
        host.innerHTML = '<p class="stage-error">舞台数据或 stage-model.js 未加载；' +
          '请确认 assets/drape-stage-data.js 与 stage-model.js 存在。</p>'
      }
      return
    }

    if (host) {
      host.innerHTML = MODEL.renderStageSvg(DATA)
      var svg = host.querySelector('svg')
      if (svg) wireControls(svg)
    }
    if (fallback) fallback.style.display = 'none'

    var overlay = MODEL.classifyOverlay(DATA.layers.coarse.flat, DATA.layers.fine.flat)
    fillPointTable('table-coarse-body', overlay.coarse)
    fillPointTable('table-fine-body', overlay.fine)
    fillFlatCode('flat-coarse', DATA.layers.coarse.flat)
    fillFlatCode('flat-fine', DATA.layers.fine.flat)
    renderVerification()

    window.DRAPE_STAGE = {
      model: MODEL,
      data: DATA,
      overlay: overlay,
      svg: host ? host.querySelector('svg') : null
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
}());
