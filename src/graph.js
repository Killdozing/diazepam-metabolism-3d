'use strict';

// The same projected node centers anchor the spheres, SVG arrows and HTML buttons.
function createPathwayMap(data, onSelect) {
  const plot = document.getElementById('plot');
  const routes = document.getElementById('routes');
  const world = document.getElementById('world');
  const labels = document.getElementById('nodeLayer');
  const view3d = document.getElementById('view3d');
  const view2d = document.getElementById('view2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const palette = { parent: '#81dfb8', metabolite: '#efb167', conjugate: '#c3afe2' };
  const layouts = {
    Diazepam: [
      [0.12, 0.46, 24],
      [0.5, 0.105, 14],
    ],
    Nordiazepam: [
      [0.37, 0.235, 4],
      [0.245, 0.359, 6],
    ],
    Temazepam: [
      [0.37, 0.695, -22],
      [0.735, 0.359, -13],
    ],
    Oxazepam: [
      [0.63, 0.235, 17],
      [0.31, 0.61, 10],
    ],
    'Temazepam glucuronide': [
      [0.865, 0.695, -6],
      [0.755, 0.84, -7],
    ],
    'Oxazepam glucuronide': [
      [0.865, 0.235, -15],
      [0.26, 0.84, -10],
    ],
  };
  const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const nodes = new Map();
  const edges = [];
  let renderer,
    scene,
    group,
    camera,
    sphereGeometry,
    mode = '2d';
  let width = 0,
    height = 0,
    portrait = false,
    zoom = 1,
    yaw = 0,
    pitch = 0;
  let frame = 0,
    drag = null,
    visible = true;
  let state = { selected: 'Diazepam', stage: 0, tracing: false, playing: false };

  function createOrb(kind) {
    const THREE = window.THREE;
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(palette[kind]) }, emphasis: { value: 1 } },
      vertexShader: [
        'varying vec3 n; varying vec3 localN;',
        'void main(){ n=normalize(normalMatrix*normal); localN=normal;',
        'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 tint; uniform float emphasis; varying vec3 n; varying vec3 localN;',
        'void main(){ vec3 N=normalize(n); vec3 L=normalize(vec3(-0.58,0.74,0.60));',
        'float light=max(dot(N,L),0.0); float edge=pow(1.0-max(N.z,0.0),2.6);',
        'float glint=pow(max(dot(N,normalize(L+vec3(0.0,0.0,1.0))),0.0),19.0);',
        'vec3 c=tint*(0.22+0.78*light)+vec3(0.35,0.35,0.28)*glint+tint*edge*0.48;',
        'vec3 p=normalize(localN); float lat=abs(sin(8.0*asin(clamp(p.y,-1.0,1.0))));',
        'float lon=abs(sin(9.0*atan(p.z,p.x)));',
        'c+=tint*(1.0-smoothstep(0.025,0.10,min(lat,lon)))*0.20;',
        'gl_FragColor=vec4(mix(vec3(0.11,0.20,0.22),c,emphasis),1.0); }',
      ].join('\n'),
    });
    const root = new THREE.Group();
    const sphere = new THREE.Mesh(sphereGeometry, material);
    sphere.rotation.set(0.12, -0.25, -0.25);
    root.add(sphere);
    if (kind === 'parent') {
      for (const radius of [1.43, 1.54]) {
        const points = Array.from({ length: 100 }, (_, i) => {
          const angle = (i * Math.PI) / 50;
          return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0);
        });
        const ring = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({
            color: palette.parent,
            transparent: true,
            opacity: radius < 1.5 ? 0.8 : 0.28,
          })
        );
        ring.rotation.set(1.17, 0.24, -0.4);
        root.add(ring);
      }
    }
    group.add(root);
    return { root, material };
  }

  function init3d() {
    if (!window.THREE) return;
    try {
      const THREE = window.THREE;
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0, 0);
      renderer.domElement.setAttribute('aria-hidden', 'true');
      scene = new THREE.Scene();
      group = new THREE.Group();
      scene.add(group);
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
      camera.position.z = 1200;
      sphereGeometry = new THREE.SphereGeometry(1, 48, 32);
      world.append(renderer.domElement);
      mode = '3d';
      renderer.domElement.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        setMode('2d');
        view3d.disabled = true;
        document.getElementById('mapHelp').textContent = '2D view · Select a compound for details';
      });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        view3d.disabled = false;
      });
    } catch {
      renderer = null;
    }
  }

  init3d();
  view3d.disabled = !renderer;
  for (const [name, compound] of Object.entries(data.compounds)) {
    const kind = name === 'Diazepam' ? 'parent' : compound.active ? 'metabolite' : 'conjugate';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-node';
    button.dataset.kind = kind;
    button.dataset.compound = name;
    button.setAttribute('aria-label', 'Inspect ' + name);
    button.style.setProperty('--node-color', palette[kind]);
    const orb = document.createElement('span');
    orb.className = 'node-orb';
    const text = document.createElement('span');
    text.className = 'node-label';
    text.textContent = name.split(' ')[0];
    if (!compound.active) {
      const small = document.createElement('small');
      small.textContent = 'glucuronide';
      text.append(small);
    }
    button.append(orb, text);
    button.addEventListener('click', () => onSelect(name, 'map'));
    labels.append(button);
    nodes.set(name, { name, kind, button, mesh: renderer ? createOrb(kind) : null });
  }
  for (const path of data.pathways) {
    const groupEl = svg('g');
    groupEl.dataset.from = path.from;
    groupEl.dataset.to = path.to;
    const line = svg('path');
    line.classList.add('edge-line');
    const color = path.phase === 'I' ? '#dfb57a' : '#bcacd0';
    line.setAttribute('stroke', color);
    line.setAttribute('marker-end', 'url(#head-' + path.phase + ')');
    if (path.minor) line.setAttribute('stroke-dasharray', '4 5');
    const caption = svg('text');
    caption.classList.add('route-caption');
    caption.textContent = path.enzyme;
    const dot = svg('circle');
    dot.setAttribute('r', '2.7');
    dot.setAttribute('fill', path.phase === 'I' ? '#ffda95' : '#e9d9ff');
    groupEl.append(line, caption, dot);
    routes.append(groupEl);
    edges.push({ path, groupEl, line, caption, dot, points: null });
  }

  function stageIncludes(path) {
    if (state.stage === 1) return path.from === 'Diazepam';
    if (state.stage === 2) return path.to === 'Oxazepam';
    if (state.stage === 3) return path.phase === 'II';
    return !state.tracing || path.from === state.selected || path.to === state.selected;
  }

  // Cubics keep arrowheads clear of the spheres and their labels in both layouts.
  function curve(a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const rx = a.radius + 7,
      ry = b.radius + 8;
    if (!portrait) {
      const sign = dx >= 0 ? 1 : -1;
      const slope = clamp(dy / Math.max(Math.abs(dx), 1), -0.85, 0.85);
      return [
        { x: a.x + sign * rx, y: a.y + rx * slope * 0.56 },
        { x: a.x + dx * 0.43, y: a.y + dy * 0.15 },
        { x: b.x - dx * 0.36, y: b.y - dy * 0.13 },
        { x: b.x - sign * ry, y: b.y - ry * slope * 0.52 },
      ];
    }
    if (Math.abs(dx) < width * 0.15) {
      const side = a.x > width / 2 ? 1 : -1;
      const bend = Math.min(width * 0.15, 64);
      return [
        { x: a.x + side * rx * 0.86, y: a.y + rx * 0.46 },
        { x: a.x + side * bend, y: a.y + dy * 0.31 },
        { x: b.x + side * bend, y: b.y - dy * 0.24 },
        { x: b.x + side * ry * 0.76, y: b.y - ry * 0.65 },
      ];
    }
    const sign = dx > 0 ? 1 : -1;
    return [
      { x: a.x + sign * rx * 0.86, y: a.y + rx * 0.48 },
      { x: a.x + dx * 0.44, y: a.y + dy * 0.18 },
      { x: b.x - dx * 0.35, y: b.y - dy * 0.16 },
      { x: b.x - sign * ry * 0.78, y: b.y - ry * 0.62 },
    ];
  }
  function pointAt(points, t) {
    const k = 1 - t,
      factors = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t];
    let x = 0,
      y = 0;
    for (let i = 0; i < 4; i++) {
      x += factors[i] * points[i].x;
      y += factors[i] * points[i].y;
    }
    return { x, y };
  }

  function layout() {
    if (!width || !height) return;
    const is3d = mode === '3d';
    if (is3d) {
      group.rotation.set(pitch, yaw, 0, 'YXZ');
      group.updateMatrixWorld(true);
    }
    const lit = new Set([state.selected]);
    for (const edge of edges)
      if (stageIncludes(edge.path)) {
        lit.add(edge.path.from);
        lit.add(edge.path.to);
      }
    for (const node of nodes.values()) {
      const [nx, ny, z] = layouts[node.name][portrait ? 1 : 0];
      const unit = portrait ? clamp(width / 19.5, 15, 21) : clamp(width / 29, 19, 33);
      const radius =
        unit * (node.kind === 'parent' ? 1.13 : node.kind === 'conjugate' ? 0.74 : 0.9);
      const x = (nx - 0.5) * width,
        y = (0.5 - ny) * height;
      node.x = width / 2 + x * zoom;
      node.y = height / 2 - y * zoom;
      node.radius = radius * zoom;
      if (is3d) {
        const { root, material } = node.mesh;
        root.position.set(x, y, z);
        root.scale.setScalar(radius);
        root.updateWorldMatrix(true, false);
        const projected = root.getWorldPosition(new THREE.Vector3()).project(camera);
        node.x = ((projected.x + 1) * width) / 2;
        node.y = ((1 - projected.y) * height) / 2;
        material.uniforms.emphasis.value = lit.has(node.name) ? 1 : 0.4;
      }
      const button = node.button;
      button.style.left = node.x + 'px';
      button.style.top = node.y - node.radius + 'px';
      button.style.setProperty('--r', node.radius + 'px');
      button.classList.toggle('dim', !lit.has(node.name));
      button.setAttribute('aria-pressed', String(node.name === state.selected));
    }
    for (const edge of edges) {
      const a = nodes.get(edge.path.from),
        b = nodes.get(edge.path.to);
      const points = curve(a, b);
      edge.points = points;
      const coord = (p) => p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      edge.line.setAttribute(
        'd',
        'M' + coord(points[0]) + ' C' + points.slice(1).map(coord).join(' ')
      );
      const active = stageIncludes(edge.path);
      edge.groupEl.setAttribute('opacity', active ? '1' : '.23');
      const label = pointAt(points, 0.5);
      const isSide = portrait && Math.abs(b.x - a.x) < width * 0.15;
      let labelX = label.x,
        labelY = label.y - 7;
      if (isSide) {
        labelX += a.x > width / 2 ? -8 : 9;
        labelY = label.y + 6;
      }
      // On compact screens the active step supplies the enzyme captions. The list
      // and inspector retain every reaction and qualification at all widths.
      edge.caption.style.display =
        active && (!portrait || state.stage || state.tracing) ? '' : 'none';
      edge.caption.setAttribute('x', clamp(labelX, 42, width - 42));
      edge.caption.setAttribute('y', labelY);
    }
    if (is3d) renderer.render(scene, camera);
    updateFlow(0);
    requestFlow();
  }

  function updateFlow(time) {
    const moving = state.playing && !reduceMotion.matches && visible && !document.hidden;
    for (const [i, edge] of edges.entries()) {
      const show = moving && stageIncludes(edge.path) && edge.points;
      edge.dot.style.display = show ? '' : 'none';
      if (show) {
        const p = pointAt(edge.points, (time / 2100 + i * 0.19) % 1);
        edge.dot.setAttribute('cx', p.x);
        edge.dot.setAttribute('cy', p.y);
      }
    }
  }
  function requestFlow() {
    if (frame || !state.playing || reduceMotion.matches || !visible || document.hidden) return;
    frame = requestAnimationFrame((time) => {
      frame = 0;
      updateFlow(time);
      requestFlow();
    });
  }
  function applyCamera() {
    if (renderer) {
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    document.getElementById('zoomIn').disabled = zoom >= 1.3;
    document.getElementById('zoomOut').disabled = zoom <= 0.75;
    layout();
  }
  function resize() {
    width = plot.clientWidth;
    const compact = width < 610;
    if (compact !== portrait) {
      portrait = compact;
      zoom = 1;
      yaw = 0;
      pitch = 0;
    }
    plot.dataset.portrait = String(portrait);
    height = plot.clientHeight;
    if (renderer) renderer.setSize(width, height, false);
    applyCamera();
  }
  function reset() {
    zoom = 1;
    yaw = 0;
    pitch = 0;
    applyCamera();
  }
  function changeZoom(by) {
    zoom = clamp(Math.round((zoom + by) * 100) / 100, 0.75, 1.3);
    applyCamera();
  }
  function setMode(value) {
    if (value === '3d' && (!renderer || view3d.disabled)) return;
    mode = value;
    plot.dataset.mode = value;
    world.hidden = value !== '3d';
    view3d.setAttribute('aria-pressed', String(value === '3d'));
    view2d.setAttribute('aria-pressed', String(value === '2d'));
    document.getElementById('mapHelp').textContent =
      value === '3d' ? 'Drag to rotate · Select a compound' : '2D view · Select a compound';
    reset();
  }
  view3d.addEventListener('click', () => setMode('3d'));
  view2d.addEventListener('click', () => setMode('2d'));
  document.getElementById('zoomIn').addEventListener('click', () => changeZoom(0.1));
  document.getElementById('zoomOut').addEventListener('click', () => changeZoom(-0.1));
  document.getElementById('fit').addEventListener('click', reset);
  plot.addEventListener('pointerdown', (e) => {
    if (mode !== '3d' || e.button !== 0 || e.target.closest('button') || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pitch, yaw };
    plot.setPointerCapture(e.pointerId);
    plot.dataset.dragging = 'true';
  });
  plot.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    yaw = clamp(drag.yaw + (e.clientX - drag.x) * 0.006, -0.62, 0.62);
    pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.005, -0.38, 0.38);
    layout();
  });
  function release(e) {
    if (drag && e.pointerId === drag.id) {
      drag = null;
      delete plot.dataset.dragging;
    }
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    plot.addEventListener(event, release);
  plot.addEventListener(
    'wheel',
    (e) => {
      // Plain scrolling stays available for navigating the page.
      if (!e.altKey || !e.deltaY) return;
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? 0.1 : -0.1);
    },
    { passive: false }
  );
  plot.addEventListener('keydown', (e) => {
    if (e.target !== plot) return;
    if (e.key === '+' || e.key === '=') changeZoom(0.1);
    else if (e.key === '-') changeZoom(-0.1);
    else if (e.key === 'Home') reset();
    else if (mode === '3d' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        yaw = clamp(yaw + (e.key === 'ArrowLeft' ? -0.13 : 0.13), -0.62, 0.62);
      else pitch = clamp(pitch + (e.key === 'ArrowUp' ? -0.1 : 0.1), -0.38, 0.38);
      layout();
    } else return;
    e.preventDefault();
  });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(plot);
  else window.addEventListener('resize', resize);
  if (window.IntersectionObserver)
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      updateFlow(0);
      requestFlow();
    }).observe(plot);
  reduceMotion.addEventListener?.('change', () => {
    updateFlow(0);
    requestFlow();
  });
  document.addEventListener('visibilitychange', () => {
    updateFlow(0);
    requestFlow();
  });
  setMode(mode);
  resize();
  return {
    update(next) {
      state = next;
      layout();
    },
  };
}
