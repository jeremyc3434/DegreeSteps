/* Homepage 120-credit stack. Uses only the published numbers embedded in the page. */
(function () {
  'use strict';
  const root = document.querySelector('[data-home-stack]');
  const dataNode = document.getElementById('home-stack-data');
  if (!root || !dataNode) return;
  let data;
  try { data = JSON.parse(dataNode.textContent); } catch { return; }
  const money = value => new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0}).format(value);
  const featured = data.featured;
  const paths = new Map((data.paths || []).map(plan => [plan.id, plan]));
  if (featured) paths.set(featured.id, featured);
  let current = featured;
  let held = 0;

  const caption = root.querySelector('[data-stack-caption]');
  const track = root.querySelector('[data-stack-track]');
  const transfer = root.querySelector('[data-stack-transfer]');
  const school = root.querySelector('[data-stack-school]');
  const outside = root.querySelector('[data-stack-outside]');
  const university = root.querySelector('[data-stack-university]');
  const estimate = root.querySelector('[data-stack-estimate]');
  const time = root.querySelector('[data-stack-time]');
  const costTransfer = root.querySelector('[data-stack-cost-transfer]');
  const costFull = root.querySelector('[data-stack-cost-full]');
  const costTransferLabel = root.querySelector('[data-stack-cost-transfer-label]');
  const costFullLabel = root.querySelector('[data-stack-cost-full-label]');
  const planLink = root.querySelector('[data-stack-plan-link]');
  const planSelect = root.querySelector('[data-stack-plan]');
  const title = root.querySelector('#home-featured-title');
  const schoolLine = root.querySelector('[data-stack-school-line]');
  const schoolMark = root.querySelector('.home-route-school-mark');
  const savings = root.querySelector('[data-stack-savings]');
  const savingsValue = root.querySelector('[data-stack-savings-value]');
  const note = root.querySelector('[data-stack-note]');
  const finishLabel = root.querySelector('.home-featured-stats > div:nth-child(2) dt');
  const timeLabel = root.querySelector('.home-featured-stats > div:nth-child(4) dt');

  function setPressed(selector, attr, value) {
    root.querySelectorAll(selector).forEach(button => button.setAttribute('aria-pressed', button.getAttribute(attr) === String(value) ? 'true' : 'false'));
  }

  function render() {
    const plan = current || featured;
    const total = held > 0 ? 120 : plan.total;
    const transferCount = held > 0 ? held : plan.outside;
    const schoolCount = Math.max(0, total - transferCount);
    const transferPct = total ? Math.round(transferCount / total * 100) : 0;
    if (transfer) transfer.style.width = transferPct + '%';
    if (school) school.style.width = Math.max(0, 100 - transferPct) + '%';
    if (track) track.setAttribute('aria-label', transferCount + ' transfer credits and ' + schoolCount + ' remaining toward ' + total);
    if (caption) caption.textContent = held > 0
      ? held + ' credits already held · ' + schoolCount + ' remaining toward 120'
      : plan.outside + ' of ' + plan.total + ' credits you can take outside';
    if (outside) outside.textContent = held > 0 ? held + ' of 120' : plan.outside + ' of ' + plan.total;
    if (university) university.textContent = (held > 0 ? schoolCount : plan.university) + ' credits';
    if (estimate && Number.isFinite(plan.estimateMin)) estimate.textContent = money(plan.estimateMin) + '–' + money(plan.estimateMax);
    if (time) {
      if (plan.termsMin && plan.termsMax) time.textContent = plan.termsMin + '–' + plan.termsMax + ' six-month terms';
      else if (plan.pace) time.textContent = String(plan.pace).replace(/YourPace sessions/gi,'self-paced terms').replace(/competency units/gi,'credits');
    }
    const maxCost = Math.max(plan.estimateMax || 0, plan.fullMax || 0, 1);
    if (costTransfer && Number.isFinite(plan.estimateMax)) costTransfer.style.width = Math.max(8, Math.round(plan.estimateMax / maxCost * 100)) + '%';
    if (costTransferLabel && Number.isFinite(plan.estimateMin)) costTransferLabel.textContent = money(plan.estimateMin) + '–' + money(plan.estimateMax);
    if (costFull && Number.isFinite(plan.fullMax)) costFull.style.width = Math.max(8, Math.round(plan.fullMax / maxCost * 100)) + '%';
    if (costFullLabel && Number.isFinite(plan.fullMin)) costFullLabel.textContent = money(plan.fullMin) + '–' + money(plan.fullMax);
    if (planLink && plan.path) {
      planLink.href = plan.path;
      planLink.textContent = 'See the ' + plan.label + ' plan';
    }
    if (title) title.textContent = plan.heroLabel || plan.label;
    if (schoolLine) schoolLine.textContent = [plan.school, plan.format].filter(Boolean).join(' · ');
    if (schoolMark && plan.shortSchool && !schoolMark.querySelector('img')) schoolMark.textContent = plan.shortSchool;
    if (finishLabel) finishLabel.textContent = 'Finish at ' + (plan.shortSchool || 'the university');
    if (timeLabel) timeLabel.textContent = 'Time at ' + (plan.shortSchool || 'the university');
    if (note) note.textContent = 'These numbers come from the published ' + plan.label + ' plan. ' + (plan.shortSchool || 'The university') + ' decides which credits transfer. Estimate is before aid, books, and living costs.';
    if (savings) {
      const hasSavings = Number.isFinite(plan.saveMin) && Number.isFinite(plan.saveMax);
      savings.hidden = !hasSavings;
      if (hasSavings && savingsValue) savingsValue.textContent = money(plan.saveMin) + '–' + money(plan.saveMax);
    }
    if (planSelect && plan.id) planSelect.value = plan.id;
  }

  function choosePlan(id) {
    const next = paths.get(id);
    if (!next) return;
    current = next;
    held = 0;
    setPressed('[data-stack-credits]', 'data-stack-credits', '0');
    render();
  }

  root.addEventListener('click', event => {
    const creditBtn = event.target.closest('[data-stack-credits]');
    if (creditBtn) {
      held = Number(creditBtn.getAttribute('data-stack-credits')) || 0;
      setPressed('[data-stack-credits]', 'data-stack-credits', held);
      render();
    }
  });
  if (planSelect) planSelect.addEventListener('change', () => choosePlan(planSelect.value));
})();
