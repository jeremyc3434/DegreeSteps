/* This control is independent of saved-plan links and change alerts. */
(function () {
  'use strict';
  async function preference(change) {
    const response = await fetch('/api/welcome', {
      method: change ? 'POST' : 'GET',
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      ...(change ? {headers: {'Content-Type':'application/json','X-Portal-Request':'1'}, body: JSON.stringify(change)} : {})
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    if (typeof data.active !== 'boolean' || typeof data.enabled !== 'boolean') throw new Error('invalid');
    return data;
  }
  async function mount(panel, items, selectedId) {
    const plans = items.filter(plan => plan && plan.id);
    const name = plan => plan.title || plan.degree || 'My saved plan';
    const node = (tag, text, className) => {
      const el = document.createElement(tag);
      if (text) el.textContent = text;
      if (className) el.className = className;
      return el;
    };
    const heading = node('h2', 'Planning tips');
    const status = node('p');
    status.setAttribute('role','status');
    status.tabIndex = -1;
    function retry(message) {
      const refresh = node('button','Check settings again','portal-secondary');
      refresh.type = 'button';
      refresh.onclick = () => { refresh.disabled = true; void mount(panel,items,selectedId); };
      status.textContent = message;
      panel.replaceChildren(heading,status,refresh);
      panel.hidden = false;
    }
    function show(data, message) {
      panel.hidden = !data.active && (!data.enabled || !plans.length) && !message;
      panel.replaceChildren(heading);
      if (panel.hidden) return;
      const form = node('form');
      const button = node('button',data.active ? 'Stop planning tips' : 'Send me tips','portal-secondary');
      button.type = 'submit';
      const select = node('select');
      const consent = node('input');
      if (data.active) {
        const plan = plans.find(item => item.id === data.portalPlanId);
        panel.append(node('p',(data.enabled ? 'Tips are on' : 'Tips are paused') + (plan ? ' for ' + name(plan) : '') + '. Up to four emails over 21 days.'));
      } else if (data.enabled && data.consentText && data.consentVersion && plans.length) {
        panel.append(node('p','Get a next step based on whether you’ve chosen a degree and marked any courses Finished.'));
        for (const plan of plans) select.add(new Option(name(plan),plan.id,false,plan.id === selectedId));
        if (plans.length > 1) {
          const label = node('label','Which saved plan or course list?');
          label.htmlFor = select.id = 'tips-plan';
          form.append(label,select);
        } else panel.append(node('p','Tips for ' + name(plans[0])));
        const label = node('label','','tips-consent');
        consent.type = 'checkbox';
        consent.required = true;
        consent.autocomplete = 'off';
        consent.checked = false;
        select.onchange = () => { consent.checked = false; };
        label.append(consent,node('span',data.consentText));
        form.append(label);
      } else {
        status.textContent = message;
        panel.replaceChildren(heading,status);
        return;
      }
      form.append(button);
      panel.append(form,status);
      status.textContent = message;
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (button.disabled || (!data.active && !consent.checked)) return;
        const change = data.active ? {subscribe:false} : {subscribe:true,portalPlanId:select.value,consentVersion:data.consentVersion};
        button.disabled = select.disabled = consent.disabled = true;
        status.textContent = 'Saving your choice…';
        try {
          const saved = await preference(change);
          if (saved.active !== change.subscribe) throw new Error('invalid');
          show(saved,saved.active ? 'You’re signed up. Look for your first tip in about two days.' : 'Planning tips are off.');
        } catch (error) {
          retry(error.message === '409' ? 'Check your settings and choose a saved course list or an unfinished plan.' : 'We couldn’t confirm your choice. Check your settings before trying again.');
        }
        status.focus({preventScroll:true});
      });
    }
    try { show(await preference(),''); }
    catch (error) {
      if (error.message === '404' || error.message === '401') panel.hidden = true;
      else retry('We couldn’t load your email settings.');
    }
  }
  window.DegreeWelcome = Object.freeze({mount});
}());
