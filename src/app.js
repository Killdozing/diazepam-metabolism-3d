'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const data = JSON.parse($('pharmacologyData').textContent);
  const { compounds, pathways, sources } = data;
  const sourceIds = Object.keys(sources);
  const compact = matchMedia('(max-width: 860px)');
  const stages = [
    {
      compound: 'Diazepam',
      note: 'Explore the complete map, or choose a step to follow a reaction.',
    },
    {
      compound: 'Diazepam',
      note: 'Diazepam first forms nordiazepam by N-demethylation or temazepam by 3-hydroxylation. Both products are active.',
    },
    {
      compound: 'Oxazepam',
      note: 'Either active intermediate can form oxazepam. The dashed arrow marks the minor route from temazepam.',
    },
    {
      compound: 'Temazepam glucuronide',
      note: 'UGTs conjugate temazepam and oxazepam separately. These inactive glucuronides undergo urinary excretion.',
    },
  ];
  const state = { selected: 'Diazepam', stage: 0, tracing: false, playing: false };
  const guideInterval = 9000;
  let timer,
    deadline = 0,
    remaining = guideInterval,
    finished = false;
  const create = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  function halfLifeText(value) {
    return value.upper ? 'Up to ' + value.upper + ' h' : value.range.join('–') + ' h';
  }
  function meanText(value) {
    return 'Mean ' + (value.approximateMean ? '≈ ' : '') + value.mean + ' h';
  }
  function citation(id) {
    const n = sourceIds.indexOf(id) + 1;
    const a = create('a', '[' + n + ']');
    a.href = '#source-' + id;
    a.setAttribute('aria-label', 'Reference ' + n + '. ' + sources[id].label);
    return a;
  }
  function sourceList(ids, container) {
    container.replaceChildren(
      ...ids.map((id) => {
        const li = create('li');
        const a = create('a', sources[id].label);
        a.href = '#source-' + id;
        li.append(a);
        return li;
      })
    );
  }
  function studyRows() {
    for (const [name, c] of Object.entries(compounds)) {
      $('compoundSelect').add(new Option(name, name));
      if (!c.halfLife) continue;
      const h = c.halfLife;
      const row = create('tr');
      const heading = create('th', name);
      heading.scope = 'row';
      const value = create('td', halfLifeText(h));
      if (h.mean) value.append(create('span', meanText(h), 'mean'));
      const context = create('td', h.context + ' ');
      context.append(citation(h.source));
      row.append(heading, value, context);
      $('comparisonBody').append(row);
    }
    for (const path of pathways) {
      const li = create('li');
      li.append(
        create('strong', path.from + ' → ' + path.to),
        create('span', path.reaction + ' · ' + path.enzyme, 'route-meta')
      );
      for (const id of path.sources) li.append(' ', citation(id));
      $('routeList').append(li);
    }
    for (const [id, source] of Object.entries(sources)) {
      const li = create('li');
      li.id = 'source-' + id;
      li.tabIndex = -1;
      const a = create('a', source.label);
      a.href = source.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a);
      $('sourceList').append(li);
    }
    const reviewed = new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(data.reviewed + 'T12:00:00Z'));
    $('reviewDate').textContent = 'Pharmacology reviewed ' + reviewed;
  }

  function routeButtons(container, routes, incoming, emptyMessage) {
    container.replaceChildren();
    if (!routes.length) {
      container.append(create('p', emptyMessage));
      return;
    }
    for (const path of routes) {
      const target = incoming ? path.from : path.to;
      const button = create('button', target, 'route-link');
      button.type = 'button';
      button.append(create('span', path.reaction + ' · ' + path.enzyme, 'route-meta'));
      button.addEventListener('click', () => selectCompound(target, 'inspector'));
      container.append(button);
    }
  }
  function renderInspector() {
    const name = state.selected,
      c = compounds[name];
    $('compoundName').textContent = name;
    $('compoundSelect').value = name;
    $('activity').textContent = c.active ? 'Active' : 'Inactive';
    $('activity').classList.toggle('inactive', !c.active);
    $('compoundIntro').textContent = c.note;
    const box = $('halfBox');
    box.replaceChildren();
    if (c.halfLife) {
      const h = c.halfLife;
      box.append(
        create('small', 'Elimination half-life'),
        create('strong', halfLifeText(h), 'half-value')
      );
      const context = create(
        'p',
        (h.mean ? meanText(h) + '. ' : '') + h.context + ' ',
        'half-context'
      );
      context.append(citation(h.source));
      box.append(context);
    } else {
      box.append(
        create('small', 'Elimination'),
        create('strong', 'Urinary excretion', 'half-value'),
        create(
          'p',
          'Half-life values shown for the active drug apply to its unconjugated form.',
          'half-context'
        )
      );
    }
    const incoming = pathways.filter((p) => p.to === name),
      outgoing = pathways.filter((p) => p.from === name);
    routeButtons($('formation'), incoming, true, 'Administered parent drug.');
    routeButtons($('elimination'), outgoing, false, c.excretion);
    const evidence = $('evidence');
    evidence.replaceChildren();
    if (c.enzymeNote) evidence.append(create('p', c.enzymeNote));
    if ([...incoming, ...outgoing].some((p) => p.enzyme.includes('*'))) {
      evidence.append(
        create(
          'p',
          '* CYP3A4 showed the highest activity in human enzyme studies of these steps. Other CYPs also contributed in vitro.'
        )
      );
    }
    const ul = create('ul');
    sourceList(c.sources, ul);
    evidence.append(ul);
  }

  const map = createPathwayMap(data, selectCompound);
  function render() {
    renderInspector();
    for (const button of document.querySelectorAll('[data-stage]'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.stage) === state.stage));
    $('stageNote').textContent = state.tracing
      ? 'Tracing ' +
        state.selected.toLowerCase() +
        '. Highlighted arrows show its immediate precursors and products.'
      : stages[state.stage].note;
    const play = $('play');
    play.setAttribute('aria-pressed', String(state.playing));
    play.querySelector('use').setAttribute('href', state.playing ? '#i-pause' : '#i-play');
    play.querySelector('span').textContent = state.playing
      ? 'Pause guide'
      : finished
        ? 'Replay guide'
        : remaining < guideInterval
          ? 'Resume guide'
          : 'Play guide';
    map.update(state);
  }
  function stopTimer() {
    clearTimeout(timer);
    timer = undefined;
    state.playing = false;
  }
  function chooseStage(index) {
    state.stage = index;
    state.selected = stages[index].compound;
    state.tracing = false;
    finished = false;
    remaining = guideInterval;
    render();
  }
  function selectCompound(name, origin) {
    if (!Object.hasOwn(compounds, name)) return;
    stopTimer();
    finished = false;
    remaining = guideInterval;
    state.stage = 0;
    state.selected = name;
    state.tracing = true;
    render();
    if (origin === 'inspector' || (origin === 'map' && compact.matches)) {
      $('compoundName').focus({ preventScroll: true });
      if (compact.matches) $('compound').scrollIntoView({ block: 'start' });
    }
  }
  function scheduleAdvance() {
    deadline = performance.now() + remaining;
    timer = setTimeout(() => {
      if (!state.playing) return;
      if (state.stage < stages.length - 1) {
        chooseStage(state.stage + 1);
        scheduleAdvance();
      } else {
        stopTimer();
        finished = true;
        remaining = guideInterval;
        render();
      }
    }, remaining);
  }
  function pause() {
    remaining = Math.max(1, deadline - performance.now());
    stopTimer();
    render();
  }
  $('play').addEventListener('click', () => {
    if (state.playing) {
      pause();
      return;
    }
    if (state.stage === 0 || finished) chooseStage(1);
    state.playing = true;
    render();
    scheduleAdvance();
  });
  document.querySelectorAll('[data-stage]').forEach((button) =>
    button.addEventListener('click', () => {
      stopTimer();
      chooseStage(Number(button.dataset.stage));
    })
  );
  $('compoundSelect').addEventListener('change', (e) => selectCompound(e.target.value, 'picker'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.playing) pause();
  });

  const questions = [
    {
      prompt: 'Which compound can form from either nordiazepam or temazepam?',
      choices: ['Diazepam', 'Oxazepam', 'Temazepam glucuronide'],
      correct: 1,
      source: 'fda2023',
      why: 'Both oxidative routes can reach oxazepam. The temazepam route is minor relative to direct glucuronidation.',
    },
    {
      prompt: 'Which reaction accounts for most temazepam clearance?',
      choices: [
        'Direct glucuronidation',
        'N-demethylation to oxazepam',
        'Hydroxylation to nordiazepam',
      ],
      correct: 0,
      source: 'temazepam',
      why: 'UGTs convert temazepam to its inactive glucuronide, the major conjugate recovered in urine.',
    },
    {
      prompt: 'What does the oxazepam label’s mean of about 8.2 hours describe?',
      choices: [
        'Expected duration of sedation',
        'Time to clear all diazepam-derived oxazepam',
        'Elimination half-life after a single oxazepam dose',
      ],
      correct: 2,
      source: 'oxazepam',
      why: 'The figure comes from direct administration in 12 volunteers. Continued formation from a precursor changes the time course after diazepam.',
    },
  ];
  let question = 0,
    score = 0;
  function showQuestion(moveFocus = false) {
    const q = questions[question],
      quiz = $('quiz');
    $('questionCount').textContent = question + 1 + ' / ' + questions.length;
    const title = create('h3', q.prompt);
    title.tabIndex = -1;
    const choices = create('div', undefined, 'quiz-choices');
    const feedback = create('div');
    feedback.setAttribute('role', 'status');
    quiz.replaceChildren(title, choices, feedback);
    for (const [i, choice] of q.choices.entries()) {
      const button = create('button', choice);
      button.addEventListener('click', () => {
        const correct = i === q.correct;
        if (correct) score++;
        for (const b of choices.children) b.disabled = true;
        choices.children[q.correct].classList.add('answer');
        if (!correct) button.classList.add('wrong');
        const p = create('p', undefined, 'quiz-feedback');
        p.append(
          create(
            'strong',
            correct ? 'Correct. ' : 'The correct answer is ' + q.choices[q.correct] + '. '
          ),
          q.why,
          ' ',
          citation(q.source)
        );
        feedback.replaceChildren(p);
        const next = create(
          'button',
          question === questions.length - 1 ? 'See result' : 'Next question',
          'quiz-next'
        );
        next.addEventListener('click', () => {
          if (question + 1 < questions.length) {
            question++;
            showQuestion(true);
          } else {
            $('questionCount').textContent = 'Complete';
            const result = create(
              'h3',
              'You answered ' + score + ' of ' + questions.length + ' correctly.'
            );
            result.tabIndex = -1;
            const restart = create('button', 'Try again', 'quiz-next');
            restart.addEventListener('click', () => {
              score = 0;
              question = 0;
              showQuestion(true);
            });
            quiz.replaceChildren(result, restart);
            result.focus({ preventScroll: true });
          }
        });
        quiz.append(next);
        next.focus({ preventScroll: true });
      });
      choices.append(button);
    }
    if (moveFocus) title.focus({ preventScroll: true });
  }

  function prepareDestination(hash) {
    if (hash.startsWith('#source-') || hash === '#sources') $('references').open = true;
    const section = hash.startsWith('#source-')
      ? '#sources'
      : ['#half-lives', '#knowledge', '#sources'].includes(hash)
        ? hash
        : '#pathway';
    for (const a of document.querySelectorAll('nav a')) {
      if (a.getAttribute('href') === section) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) prepareDestination(a.getAttribute('href'));
  });
  window.addEventListener('hashchange', () => prepareDestination(location.hash));
  if (location.protocol === 'file:') {
    $('download').hidden = true;
    $('localBadge').hidden = false;
  }
  studyRows();
  render();
  showQuestion();
  prepareDestination(location.hash);
  if (location.hash.startsWith('#source-'))
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
