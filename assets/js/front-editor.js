/**
 * Notas Theme - Front-end editing
 *
 * Edit the note in the reading pane with core's block editor, in place.
 * Modelled on Taha Paksu's Frontend Block Editor. Only loaded for users who
 * can edit posts (see inc/front-editor.php). Plain script, no build step.
 *
 * - Edit shows on notes the user can edit (body class notas-can-edit).
 * - Saves 1.5s after you stop typing; Done saves once more for a revision.
 * - Before each save it checks the note hasn't changed elsewhere.
 * - Exposes window.notasEditor so AJAX navigation can save before leaving.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const config = window.notasFrontEditor;
	const wp = window.wp;

	if (!config || !wp || !wp.blockEditor || !wp.element || !wp.element.createRoot) {
		return;
	}

	const { createElement: el, createRoot, createPortal, useState, useEffect, useRef, useCallback, Fragment } = wp.element;
	const { BlockEditorProvider, BlockList, BlockTools, WritingFlow, ObserveTyping, BlockInspector, BlockEditorKeyboardShortcuts } = wp.blockEditor;
	const { SlotFillProvider, Popover, Button } = wp.components;
	const { parse, serialize } = wp.blocks;
	const { __ } = wp.i18n;

	const SAVE_DELAY = 1500;
	const HISTORY_LIMIT = 100;
	const root = document.documentElement;

	/* ---------- Setup that only needs to happen once ---------- */

	let blocksReady = false;

	function prepareBlocks() {
		if (blocksReady) {
			return;
		}
		blocksReady = true;

		if (wp.blockLibrary && !wp.blocks.getBlockType('core/paragraph')) {
			wp.blockLibrary.registerCoreBlocks();
		}
		if (wp.hooks && wp.mediaUtils && wp.mediaUtils.MediaUpload) {
			wp.hooks.addFilter('editor.MediaUpload', 'notas/media-upload', () => wp.mediaUtils.MediaUpload);
		}
	}

	function loadEditorStyles() {
		Object.entries(config.editorStyles || {}).forEach(([handle, url]) => {
			const id = 'notas-editor-style-' + handle;
			if (!document.getElementById(id)) {
				const link = document.createElement('link');
				link.id = id;
				link.rel = 'stylesheet';
				link.href = url;
				document.head.appendChild(link);
			}
		});
	}

	function removeEditorStyles() {
		document.querySelectorAll('[id^="notas-editor-style-"]').forEach(node => node.remove());
	}

	/* ---------- Which note is in the reader ---------- */

	function currentNote() {
		const body = document.body;
		const match = body.className.match(/(?:^|\s)current-post-(\d+)/);
		if (!match) {
			return null;
		}
		return {
			id: parseInt(match[1], 10),
			base: body.classList.contains('page') ? 'pages' : 'posts'
		};
	}

	function canEditCurrent() {
		return document.body.classList.contains('notas-can-edit') && Boolean(currentNote());
	}

	function readerParts() {
		const reader = document.querySelector('.notas-reader');
		if (!reader) {
			return null;
		}
		return {
			reader,
			title: reader.querySelector('h1.wp-block-post-title'),
			content: reader.querySelector('.wp-block-post-content')
		};
	}

	/* ---------- Icons ---------- */

	function icon(path) {
		return el('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false }, path);
	}

	const pencilIcon = icon(el('path', { d: 'M14.5 5.5l4 4M4 20l1-5L15.5 4.5a1.4 1.4 0 0 1 2 0l2 2a1.4 1.4 0 0 1 0 2L9 19z' }));
	const settingsIcon = icon([
		el('rect', { key: 'r', x: 3, y: 4.5, width: 18, height: 15, rx: 2.5 }),
		el('path', { key: 'p', d: 'M14.5 4.5v15' })
	]);

	/* ---------- The editor ---------- */

	function Editor({ note, parts, inspectorHost, setStatus, controllerRef }) {
		const [blocks, setBlocks] = useState(null);
		const [host, setHost] = useState(null);

		const blocksRef = useRef(null);
		const lastModified = useRef(null);
		const dirty = useRef(false);
		const editedThisSession = useRef(false);
		const conflict = useRef(false);
		const timer = useRef(null);
		const saving = useRef(Promise.resolve());
		const history = useRef({ stack: [], index: -1, applying: false });

		const restBase = '/wp/v2/' + note.base + '/' + note.id;

		/* Saving */

		const doSave = useCallback(({ final = false, force = false } = {}) => {
			clearTimeout(timer.current);
			timer.current = null;

			const run = async () => {
				if (!blocksRef.current) {
					return;
				}
				if (!final && !dirty.current) {
					return;
				}
				if (final && !editedThisSession.current) {
					return;
				}
				if (conflict.current && !force) {
					throw new Error('conflict');
				}

				setStatus('saving');

				if (!force) {
					const current = await wp.apiFetch({ path: restBase + '?context=edit&_fields=modified_gmt' });
					if (current.modified_gmt !== lastModified.current) {
						conflict.current = true;
						setStatus('conflict');
						throw new Error('conflict');
					}
				}

				const data = { content: serialize(blocksRef.current) };
				if (parts.title) {
					data.title = parts.title.textContent.trim();
				}

				const wasDirty = dirty.current;
				dirty.current = false;

				try {
					const result = await wp.apiFetch({
						path: restBase + (final ? '' : '?notas_quiet_save=1'),
						method: 'POST',
						data
					});
					lastModified.current = result.modified_gmt;
					conflict.current = false;
					setStatus(dirty.current ? 'unsaved' : 'saved');
				} catch (error) {
					dirty.current = dirty.current || wasDirty;
					setStatus('error');
					throw error;
				}
			};

			// Saves run one after another
			const next = saving.current.catch(() => {}).then(run);
			saving.current = next;
			return next;
		}, [restBase, parts, setStatus]);

		const markDirty = useCallback(() => {
			dirty.current = true;
			editedThisSession.current = true;
			if (conflict.current) {
				return;
			}
			setStatus('unsaved');
			clearTimeout(timer.current);
			timer.current = setTimeout(() => {
				doSave().catch(() => {});
			}, SAVE_DELAY);
		}, [doSave, setStatus]);

		/* Undo / redo (the block editor store has none outside wp-admin) */

		const record = useCallback(value => {
			const h = history.current;
			if (h.applying) {
				h.applying = false;
				return;
			}
			h.stack = h.stack.slice(0, h.index + 1);
			h.stack.push(value);
			if (h.stack.length > HISTORY_LIMIT) {
				h.stack.shift();
			}
			h.index = h.stack.length - 1;
		}, []);

		const step = useCallback(direction => {
			const h = history.current;
			const target = h.index + direction;
			if (target < 0 || target >= h.stack.length) {
				return;
			}
			h.index = target;
			h.applying = true;
			blocksRef.current = h.stack[target];
			setBlocks(h.stack[target]);
			markDirty();
		}, [markDirty]);

		/* Mount: load the raw note, take over the title and content */

		useEffect(() => {
			let cancelled = false;
			const original = parts.content.innerHTML;
			const titleEl = parts.title;

			const onTitleInput = () => markDirty();
			const onTitleKey = event => {
				if (event.key === 'Enter') {
					event.preventDefault();
					const first = parts.content.querySelector('[contenteditable="true"]');
					if (first) {
						first.focus();
					}
				}
			};

			wp.apiFetch({ path: restBase + '?context=edit' })
				.then(post => {
					if (cancelled) {
						return;
					}
					const parsed = parse(post.content.raw);
					lastModified.current = post.modified_gmt;
					blocksRef.current = parsed;
					record(parsed);

					const mount = document.createElement('div');
					mount.className = 'notas-editor-canvas';
					parts.content.replaceChildren(mount);
					setHost(mount);
					setBlocks(parsed);

					if (titleEl) {
						titleEl.contentEditable = 'plaintext-only';
						if (titleEl.contentEditable !== 'plaintext-only') {
							titleEl.contentEditable = 'true';
						}
						titleEl.spellcheck = true;
						titleEl.addEventListener('input', onTitleInput);
						titleEl.addEventListener('keydown', onTitleKey);
					}
					setStatus('saved');
				})
				.catch(() => {
					if (!cancelled) {
						setStatus('load-error');
					}
				});

			return () => {
				cancelled = true;
				clearTimeout(timer.current);
				if (titleEl) {
					titleEl.removeAttribute('contenteditable');
					titleEl.removeEventListener('input', onTitleInput);
					titleEl.removeEventListener('keydown', onTitleKey);
				}
				if (!parts.content.querySelector('.notas-editor-canvas')) {
					parts.content.innerHTML = original;
				}
			};
		}, []); // eslint-disable-line react-hooks/exhaustive-deps

		/* Let the toolbar and navigation reach the editor */

		useEffect(() => {
			controllerRef.current = {
				save: options => doSave(options),
				isDirty: () => dirty.current || timer.current !== null,
				edited: () => editedThisSession.current,
				undo: () => step(-1),
				redo: () => step(1)
			};
			return () => {
				controllerRef.current = null;
			};
		}, [doSave, step, controllerRef]);

		/* Keyboard: undo/redo inside the note, Cmd+S saves now */

		useEffect(() => {
			function onKeyDown(event) {
				const mod = event.metaKey || event.ctrlKey;
				if (!mod) {
					return;
				}
				const key = event.key.toLowerCase();
				if (key === 's') {
					event.preventDefault();
					doSave().catch(() => {});
					return;
				}
				const inNote = parts.content.contains(event.target);
				if (!inNote) {
					return;
				}
				if (key === 'z' || key === 'y') {
					event.preventDefault();
					step(key === 'y' || event.shiftKey ? 1 : -1);
				}
			}
			document.addEventListener('keydown', onKeyDown, true);
			return () => document.removeEventListener('keydown', onKeyDown, true);
		}, [doSave, step, parts]);

		if (!blocks || !host) {
			return null;
		}

		const settings = Object.assign({}, config.settings, {
			hasFixedToolbar: false,
			focusMode: false,
			mediaUpload: wp.mediaUtils ? function({ allowedTypes, additionalData = {}, filesList, onError, onFileChange }) {
				wp.mediaUtils.uploadMedia({
					allowedTypes,
					additionalData: Object.assign({ post: note.id }, additionalData),
					filesList,
					maxUploadFileSize: config.settings.maxUploadFileSize,
					wpAllowedMimeTypes: config.settings.allowedMimeTypes,
					onError: ({ message }) => onError(message),
					onFileChange
				});
			} : undefined
		});

		const KeyboardShortcuts = BlockEditorKeyboardShortcuts && BlockEditorKeyboardShortcuts.Register;

		return el(
			BlockEditorProvider,
			{
				value: blocks,
				settings,
				onInput: value => {
					blocksRef.current = value;
					setBlocks(value);
					markDirty();
				},
				onChange: value => {
					blocksRef.current = value;
					setBlocks(value);
					record(value);
					markDirty();
				}
			},
			KeyboardShortcuts ? el(KeyboardShortcuts) : null,
			createPortal(
				el(BlockTools, null,
					el(WritingFlow, null,
						el(ObserveTyping, null,
							el(BlockList)
						)
					)
				),
				host
			),
			inspectorHost ? createPortal(el(BlockInspector), inspectorHost) : null,
			el(Popover.Slot)
		);
	}

	/* ---------- Toolbar: Edit, status, Settings, Done ---------- */

	const STATUS_TEXT = {
		loading: __('Opening…', 'notas'),
		saved: __('Saved', 'notas'),
		unsaved: __('Edited', 'notas'),
		saving: __('Saving…', 'notas'),
		error: __('Couldn’t save', 'notas'),
		conflict: __('Changed elsewhere', 'notas'),
		'load-error': __('Couldn’t open this note', 'notas')
	};

	function App() {
		const [canEdit, setCanEdit] = useState(canEditCurrent());
		const [session, setSession] = useState(null);
		const [status, setStatus] = useState('saved');
		const [inspectorOpen, setInspectorOpen] = useState(false);
		const [inspectorHost, setInspectorHost] = useState(null);
		const controllerRef = useRef(null);
		const sessionRef = useRef(null);
		sessionRef.current = session;

		// Body classes change when another note loads
		useEffect(() => {
			const observer = new MutationObserver(() => setCanEdit(canEditCurrent()));
			observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
			return () => observer.disconnect();
		}, []);

		useEffect(() => {
			root.classList.toggle('notas-is-editing', Boolean(session));
			root.classList.toggle('notas-inspector-open', Boolean(session) && inspectorOpen);
		}, [session, inspectorOpen]);

		const start = useCallback(() => {
			const note = currentNote();
			const parts = readerParts();
			if (!note || !parts || !parts.content) {
				return;
			}
			prepareBlocks();
			loadEditorStyles();
			setStatus('loading');
			setSession({ note, parts, key: Date.now() });
		}, []);

		const close = useCallback(() => {
			sessionRef.current = null;
			setSession(null);
			setInspectorOpen(false);
			removeEditorStyles();
		}, []);

		// Save, close the editor, and optionally show the saved note
		const finish = useCallback(async ({ reload = true, discard = false } = {}) => {
			if (!sessionRef.current) {
				return;
			}
			const controller = controllerRef.current;
			if (controller && !discard) {
				await controller.save({ final: true });
			}
			const edited = controller && controller.edited();
			close();
			if (reload && (edited || discard) && window.notasNavigation) {
				await window.notasNavigation.load(window.location.href, { push: false });
			}
			// The title, date group and preview may have changed
			if (edited && window.notasNoteList) {
				window.notasNoteList.refresh();
			}
		}, [close]);

		const overwrite = useCallback(async () => {
			const controller = controllerRef.current;
			if (controller) {
				await controller.save({ force: true }).catch(() => {});
			}
		}, []);

		// For AJAX navigation and the browser
		useEffect(() => {
			window.notasEditor = {
				isEditing: () => Boolean(sessionRef.current),
				finish: options => finish(options)
			};

			function beforeUnload(event) {
				const controller = controllerRef.current;
				if (sessionRef.current && controller && controller.isDirty()) {
					event.preventDefault();
					event.returnValue = '';
				}
			}
			window.addEventListener('beforeunload', beforeUnload);
			return () => window.removeEventListener('beforeunload', beforeUnload);
		}, [finish]);

		// Cmd+Enter finishes, as in many note apps
		useEffect(() => {
			function onKeyDown(event) {
				if (sessionRef.current && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
					event.preventDefault();
					finish().catch(() => {});
				}
			}
			document.addEventListener('keydown', onKeyDown);
			return () => document.removeEventListener('keydown', onKeyDown);
		}, [finish]);

		if (!session) {
			if (!canEdit) {
				return null;
			}
			return el('div', { className: 'notas-edit-bar' },
				el(Button, {
					className: 'notas-edit-bar__button',
					onClick: start,
					icon: pencilIcon,
					label: __('Edit note', 'notas'),
					showTooltip: true
				})
			);
		}

		let actions;
		if (status === 'conflict') {
			actions = [
				el(Button, { key: 'discard', variant: 'tertiary', onClick: () => finish({ discard: true }) }, __('Discard my edits', 'notas')),
				el(Button, { key: 'keep', variant: 'primary', onClick: overwrite }, __('Keep mine', 'notas'))
			];
		} else if (status === 'load-error') {
			actions = [el(Button, { key: 'close', variant: 'primary', onClick: () => finish({ reload: false, discard: true }) }, __('Close', 'notas'))];
		} else {
			actions = [
				status === 'error' ? el(Button, { key: 'retry', variant: 'tertiary', onClick: () => controllerRef.current && controllerRef.current.save().catch(() => {}) }, __('Retry', 'notas')) : null,
				el(Button, {
					key: 'settings',
					className: 'notas-edit-bar__button',
					icon: settingsIcon,
					label: inspectorOpen ? __('Hide block settings', 'notas') : __('Show block settings', 'notas'),
					isPressed: inspectorOpen,
					onClick: () => setInspectorOpen(open => !open),
					showTooltip: true
				}),
				el(Button, { key: 'done', variant: 'primary', className: 'notas-edit-bar__done', onClick: () => finish().catch(() => {}) }, __('Done', 'notas'))
			];
		}

		return el(Fragment, null,
			el('div', { className: 'notas-edit-bar is-editing' },
				el('span', { className: 'notas-edit-bar__status is-' + status, role: 'status' }, STATUS_TEXT[status] || ''),
				actions
			),
			el('div', {
				className: 'notas-inspector' + (inspectorOpen ? ' is-open' : ''),
				ref: setInspectorHost,
				'aria-label': __('Block settings', 'notas'),
				role: 'region',
				hidden: !inspectorOpen
			}),
			el(SlotFillProvider, null,
				el(Editor, {
					key: session.key,
					note: session.note,
					parts: session.parts,
					inspectorHost,
					setStatus,
					controllerRef
				})
			)
		);
	}

	function boot() {
		if (!document.querySelector('.notas-reader')) {
			return;
		}
		const container = document.createElement('div');
		container.className = 'notas-front-editor';
		document.body.appendChild(container);
		createRoot(container).render(el(App));
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', boot);
	} else {
		boot();
	}
})();
