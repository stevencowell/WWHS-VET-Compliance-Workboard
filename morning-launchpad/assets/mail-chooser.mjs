// Card clicks and Quick links use the same native dialogs. No stored preference.
function wireChooser(id, closeSelector) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  document.addEventListener('click', event => {
    const card = event.target.closest?.('.destination-card[aria-controls="' + id + '"]');
    if (!card) return;
    event.preventDefault();
    if (dialog.open) return;
    if (id === 'ai-console-chooser') card.focus({preventScroll: true});
    dialog.showModal();
  });

  const status = dialog.querySelector('[role="status"]');
  if (status) dialog.addEventListener('close', () => { status.textContent = ''; });

  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = dialog.querySelectorAll('a[href], button:not([disabled])');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  dialog.addEventListener('click', event => {
    if (event.target.closest?.('[data-team-unavailable]')) {
      status.textContent = 'Team Console isn’t linked yet. You can open it from the Desktop.';
      return;
    }
    if (event.target.closest?.(closeSelector)) {
      dialog.close();
      return;
    }
    // A click on the dialog's padding is inside; only its backdrop dismisses it.
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      dialog.close();
    }
  });
}

wireChooser('mail-chooser', '[data-close-mail]');
wireChooser('ai-console-chooser', '[data-close-console]');
