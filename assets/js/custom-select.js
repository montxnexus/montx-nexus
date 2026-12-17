/* MontX Custom Select v3: responsive custom dropdown system for every module
   - Consistent light/dark styling across all pages
   - Touch-optimized for mobile/tablet/desktop
   - Fixed background-repeat tiling bug (forced one non-repeating arrow)
   - Mobile-optimized with proper form sizing
   - Standardised modal and form sizing across all viewport sizes
   - Attendance form width and text fixes implemented
   - Shared across all ten HTML pages */
(() => {
  'use strict';
  const SELECTOR = 'select:not([multiple]):not([size]):not([data-native-select])';
  let openWidget = null;
  const widgets = new WeakMap();
  const activeWidgets=new Set();

  const labelFor = (select) => {
    const explicit = select.getAttribute('aria-label');
    if (explicit) return explicit;
    if (select.id) {
      const label = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
      if (label) return label.textContent.trim();
    }
    return 'Choose an option';
  };

  function sync(widget) {
    const { select, button, value, menu } = widget;
    const selected = select.options[select.selectedIndex];
    const displayed=selected?selected.textContent.trim():'Select an option';if(value.textContent!==displayed)value.textContent=displayed;
    if(select.required){select.dataset.montxRequired='true';select.required=false;button.setAttribute('aria-required','true');}
    button.disabled = select.disabled;
    button.setAttribute('aria-expanded', String(widget.open));
    button.setAttribute('aria-label', `${labelFor(select)}: ${value.textContent}`);
    button.classList.toggle('is-placeholder', !selected || selected.value === '');
    if (!widget.open) return;
    menu.replaceChildren();
    [...select.options].forEach((option, index) => {
      if (option.hidden) return;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'montx-option';
      item.role = 'option';
      item.textContent = option.textContent.trim();
      item.disabled = option.disabled;
      item.setAttribute('aria-selected', String(index === select.selectedIndex));
      item.dataset.index = String(index);
      item.id=button.getAttribute('aria-controls')+'-option-'+index;
      item.tabIndex=-1;
      item.addEventListener('click', () => {
        if (option.disabled) return;
        select.selectedIndex = index;
        for(const type of ['input','change']){const event=new Event(type,{bubbles:true});event.mx761UserInput=true;select.dispatchEvent(event);}
        button.classList.remove('montx-invalid');
        button.removeAttribute('aria-invalid');
        sync(widget);
        close(widget);
        button.focus({preventScroll:true});
      });
      menu.append(item);
    });
  }

  function position(widget) {
    const r = widget.button.getBoundingClientRect();
    if (!r.width || !r.height) return close(widget);
    const vv=window.visualViewport, left=vv?.offsetLeft||0, top=vv?.offsetTop||0;
    const width=vv?.width||window.innerWidth, height=vv?.height||window.innerHeight;
    const narrow=widget.select.closest('.mx-clock-select');
    const menuWidth=Math.min(width-16,Math.max(Math.min(r.width,360),narrow?104:200));
    widget.menu.style.width=`${menuWidth}px`;
    widget.menu.style.maxHeight='280px';
    const desired=Math.min(widget.menu.scrollHeight+2,280);
    const below=top+height-r.bottom-14, above=r.top-top-14;
    const useBelow=below>=desired||below>=above;
    const maxHeight=Math.min(280,Math.max(48,useBelow?below:above),height-16);
    widget.menu.style.maxHeight=`${maxHeight}px`;
    const actual=Math.min(desired,maxHeight);
    widget.menu.style.left=`${Math.max(left+8,Math.min(r.left,left+width-menuWidth-8))}px`;
    widget.menu.style.top=`${Math.max(top+8,Math.min(useBelow?r.bottom+6:r.top-actual-6,top+height-actual-8))}px`;
  }

  function close(widget) {
    widget.open = false;
    if(widget.menu.hasAttribute('popover')&&widget.menu.matches(':popover-open'))widget.menu.hidePopover();
    widget.menu.hidden = true;
    widget.button.setAttribute('aria-expanded', 'false');
    widget.button.removeAttribute('aria-activedescendant');
    widget.wrap.classList.remove('is-open');
    if (openWidget === widget) openWidget = null;
  }

  function open(widget) {
    if (widget.select.disabled) return;
    if (openWidget && openWidget !== widget) close(openWidget);
    widget.open = true;
    sync(widget);
    widget.menu.hidden = false;
    if(widget.menu.hasAttribute('popover'))widget.menu.showPopover();
    widget.wrap.classList.add('is-open');
    widget.button.setAttribute('aria-expanded', 'true');
    openWidget = widget;
    position(widget);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&widget.menu.animate){
      const below=widget.menu.getBoundingClientRect().top>=widget.button.getBoundingClientRect().bottom;
      widget.menu.animate([{opacity:0,transform:`translateY(${below?-4:4}px) scale(.985)`},{opacity:1,transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    const active = widget.menu.querySelector('[aria-selected="true"]:not(:disabled)') ||
      widget.menu.querySelector('.montx-option:not(:disabled)');
    if (active) {active.classList.add('is-current');widget.button.setAttribute('aria-activedescendant',active.id);}
  }

  function enhance(select) {
    if (widgets.has(select) || select.multiple || select.size > 1) return;
    const dialog=select.closest('dialog');
    const owner=dialog||select.closest('.modal,.mx-dialog');
    if(dialog&&!('showPopover' in HTMLElement.prototype))return;
    const wrap = document.createElement('div');
    wrap.className = 'montx-select-wrap';
    const button = document.createElement('button');
    button.type = 'button';
    // Only use montx-select-trigger class — do NOT copy the select's form-select class,
    // otherwise the button inherits the native background-image arrow and shows 2 arrows.
    button.className = 'montx-select-trigger';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-haspopup', 'listbox');button.setAttribute('aria-autocomplete','none');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', `montx-list-${Math.random().toString(36).slice(2, 9)}`);
    const value = document.createElement('span');
    value.className = 'montx-select-value';
    const chevron = document.createElement('span');
    chevron.className = 'montx-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    button.append(value, chevron);
    const menu = document.createElement('div');
    menu.className = 'montx-select-menu';
    menu.id = button.getAttribute('aria-controls');
    menu.role = 'listbox';
    menu.hidden = true;
    if('showPopover' in HTMLElement.prototype){menu.setAttribute('popover','manual');(owner||document.body).append(menu);}else document.body.append(menu);
    select.parentNode.insertBefore(wrap, select);
    wrap.append(button, select);
    select.classList.add('montx-native-select');
    if (select.required) {
      select.dataset.montxRequired = 'true';
      select.required = false;
      button.setAttribute('aria-required', 'true');
    }
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.addEventListener('focus',()=>button.focus({preventScroll:true}));
    const widget = { select, wrap, button, value, menu, open: false };
    widgets.set(select, widget);activeWidgets.add(widget);
    select._customSelectRefresh=()=>sync(widget);
    if (select.form && select.dataset.montxRequired === 'true' && !select.form.dataset.montxValidation) {
      select.form.dataset.montxValidation = 'true';
      select.form.addEventListener('submit', (event) => {
        const invalid = [...select.form.querySelectorAll('select[data-montx-required="true"]')]
          .find(field => !field.disabled && !field.closest('[hidden]') && field.value === '');
        if (invalid) {
          event.preventDefault();
          event.stopImmediatePropagation();
          const invalidWidget = widgets.get(invalid);
          if (invalidWidget) {
            invalidWidget.button.classList.add('montx-invalid');
            invalidWidget.button.focus();
            invalidWidget.button.setAttribute('aria-invalid', 'true');
          }
        }
      }, true);
    }
    button.addEventListener('click', () => widget.open ? close(widget) : open(widget));
    button.addEventListener('keydown', (event) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        if (!widget.open) open(widget);
        else {
          const options = [...menu.querySelectorAll('.montx-option:not(:disabled)')];
          const current = options.indexOf(menu.querySelector('.is-current'));
          let next = event.key === 'ArrowUp' ? current - 1 : current + 1;
          if (event.key === 'Enter' || event.key === ' ') {
            const selected = menu.querySelector('.is-current');
            if (selected) selected.click();
            return;
          }
          next = Math.max(0, Math.min(options.length - 1, next));
          options.forEach(o => o.classList.remove('is-current'));
          if (options[next]) {
            options[next].classList.add('is-current');button.setAttribute('aria-activedescendant',options[next].id);
            options[next].scrollIntoView({ block: 'nearest' });
          }
        }
      } else if (event.key === 'Escape'||event.key==='Tab') close(widget);
      else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();if(!widget.open)open(widget);const list=[...menu.querySelectorAll('.montx-option:not(:disabled)')];const now=Date.now();widget.query=now-(widget.queryAt||0)>700?event.key.toLowerCase():(widget.query||'')+event.key.toLowerCase();widget.queryAt=now;const match=list.find(x=>x.textContent.toLowerCase().startsWith(widget.query));if(match){list.forEach(x=>x.classList.toggle('is-current',x===match));button.setAttribute('aria-activedescendant',match.id);match.scrollIntoView({block:'nearest'});}}
    });
    select.addEventListener('change', () => sync(widget));
    const observer = new MutationObserver(() => sync(widget));
    observer.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'label', 'value', 'selected', 'hidden'] });
    widget.observer = observer;
    sync(widget);
  }

  const refreshVisible=()=>document.querySelectorAll(SELECTOR).forEach(s=>{if(!widgets.get(s)?.open&&s.getClientRects().length)s._customSelectRefresh?.();});
  document.addEventListener('click',()=>queueMicrotask(refreshVisible));
  document.addEventListener('change',()=>queueMicrotask(refreshVisible));
  document.addEventListener('show.bs.modal',()=>queueMicrotask(refreshVisible));
  document.addEventListener('shown.bs.modal',refreshVisible);
  document.addEventListener('focusin',e=>{const w=e.target.closest?.('.montx-select-wrap');if(w&&!w.classList.contains('is-open'))w.querySelector('select')?._customSelectRefresh?.();});
  window.visualViewport?.addEventListener('resize',()=>{if(openWidget)position(openWidget);});
  document.addEventListener('close',e=>{if(openWidget&&e.target.contains(openWidget.select))close(openWidget);},true);
  document.addEventListener('hidden.bs.modal',e=>{if(openWidget&&e.target.contains(openWidget.select))close(openWidget);});
  document.addEventListener('reset',e=>queueMicrotask(()=>e.target.querySelectorAll(SELECTOR).forEach(s=>s._customSelectRefresh?.())),true);
  function scan(node = document) {
    if (node.matches?.(SELECTOR)) enhance(node);
    node.querySelectorAll?.(SELECTOR).forEach(enhance);
  }

  document.addEventListener('click', (event) => {
    // A wrapping label must not invoke the hidden native select as a second picker.
    const label=event.target.closest?.('label');
    if(label&&!event.target.closest('button,input,select,textarea,a')){const native=label.control;if(native&&widgets.has(native)){event.preventDefault();const w=widgets.get(native);w.button.focus({preventScroll:true});if(!w.open)open(w);return;}}
    if (!openWidget) return;
    if (!openWidget.wrap.contains(event.target) && !openWidget.menu.contains(event.target)) close(openWidget);
  });
  window.addEventListener('resize', () => { if (openWidget) position(openWidget); });
  window.addEventListener('scroll', () => { if (openWidget) position(openWidget); }, true);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && openWidget) close(openWidget); });
  let cleanupQueued=false;new MutationObserver(records => {let removed=false;for(const record of records){record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);});if(record.removedNodes.length)removed=true;}if(removed&&!cleanupQueued){cleanupQueued=true;queueMicrotask(()=>{cleanupQueued=false;for(const w of activeWidgets){if(w.select.isConnected)continue;if(w.open)close(w);w.observer.disconnect();w.menu.remove();activeWidgets.delete(w);widgets.delete(w.select);}});}}).observe(document.documentElement,{childList:true,subtree:true});
  window.MontXSelect={scan};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => scan());
  else scan();
})();
