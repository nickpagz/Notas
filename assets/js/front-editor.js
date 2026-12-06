/**
 * Notas Theme - Front-end editing
 *
 * Edit the note in the reading pane with core's block editor, in place.
 * Modelled on Taha Paksu's Frontend Block Editor. Loaded on demand by
 * front-editor-loader.js the first time Edit is pressed (see
 * inc/front-editor.php). Plain script, no build step.
 *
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
	const { SlotFillProvider, Popover, Button, PanelBody } = wp.components;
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

	const settingsIcon = icon([
		el('rect', { key: 'r', x: 3, y: 4.5, width: 18, height: 15, rx: 2.5 }),
		el('path', { key: 'p', d: 'M14.5 4.5v15' })
	]);

	/* ---------- The editor ---------- */

	function isEmptyNote(title, blocks) {
		if (title) {
			return false;
		}
		return !blocks || blocks.length === 0 ||
			(blocks.length === 1 && wp.blocks.isUnmodifiedDefaultBlock(blocks[0]));
	}

	function Editor({ note, parts, inspectorHost, setStatus, setPostStatus, controllerRef }) {
		const [blocks, setBlocks] = useState(null);
		const [host, setHost] = useState(null);

		// A new note has no post until there's something to save
		const postId = useRef(note.id);
		const postLink = useRef(null);

		const blocksRef = useRef(null);
		const lastModified = useRef(null);
		const dirty = useRef(false);
		const editedThisSession = useRef(false);
		const conflict = useRef(false);
		const timer = useRef(null);
		const saving = useRef(Promise.resolve());
		const history = useRef({ stack: [], index: -1, applying: false });

		// The note this one follows up on (see inc/follow-ups.php), saved with the note
		const [parent, setParent] = useState(0);
		const [hasFollowUps, setHasFollowUps] = useState(false);
		const parentRef = useRef(0);
		const parentChanged = useRef(false);

		const collection = '/wp/v2/' + note.base;

		/* Saving */

		const doSave = useCallback(({ final = false, force = false, publish = false } = {}) => {
			clearTimeout(timer.current);
			timer.current = null;

			const run = async () => {
				if (!blocksRef.current) {
					return;
				}
				if (!final && !dirty.current) {
					return;
				}
				if (final && !editedThisSession.current && !publish) {
					return;
				}
				if (conflict.current && !force) {
					throw new Error('conflict');
				}

				const title = parts.title ? parts.title.textContent.trim() : undefined;

				// A new note: create it as a draft on the first save with something in it
				if (!postId.current) {
					if (isEmptyNote(title, blocksRef.current)) {
						return;
					}
					setStatus('saving');
					const wasDirtyNew = dirty.current;
					dirty.current = false;
					const createData = {
						title: title || '',
						content: serialize(blocksRef.current),
						status: publish ? 'publish' : 'draft'
					};
					if (parentRef.current) {
						createData.notas_parent = parentRef.current;
					}
					const parentWasChanged = parentChanged.current;
					parentChanged.current = false;
					try {
						const created = await wp.apiFetch({
							path: collection,
							method: 'POST',
							data: createData
						});
						postId.current = created.id;
						parentRef.current = created.notas_parent || 0;
						setParent(parentRef.current);
						postLink.current = created.link;
						lastModified.current = created.modified_gmt;
						setPostStatus(created.status);
						setStatus(dirty.current ? 'unsaved' : 'saved');
					} catch (error) {
						dirty.current = dirty.current || wasDirtyNew;
						parentChanged.current = parentChanged.current || parentWasChanged;
						setStatus('error');
						throw error;
					}
					return;
				}

				const restBase = collection + '/' + postId.current;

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
				if (title !== undefined) {
					data.title = title;
				}
				if (publish) {
					data.status = 'publish';
				}
				const parentWasChanged = parentChanged.current;
				if (parentWasChanged) {
					data.notas_parent = parentRef.current;
				}

				const wasDirty = dirty.current;
				dirty.current = false;
				parentChanged.current = false;

				try {
					const result = await wp.apiFetch({
						path: restBase + (final ? '' : '?notas_quiet_save=1'),
						method: 'POST',
						data
					});
					lastModified.current = result.modified_gmt;
					postLink.current = result.link;
					setPostStatus(result.status);
					// Choosing a follow-up links to its parent, so show what was stored
					if (parentWasChanged && !parentChanged.current) {
						parentRef.current = result.notas_parent || 0;
						setParent(parentRef.current);
					}
					conflict.current = false;
					setStatus(dirty.current ? 'unsaved' : 'saved');
				} catch (error) {
					dirty.current = dirty.current || wasDirty;
					parentChanged.current = parentChanged.current || parentWasChanged;
					setStatus('error');
					throw error;
				}
			};

			// Saves run one after another
			const next = saving.current.catch(() => {}).then(run);
			saving.current = next;
			return next;
		}, [collection, parts, setStatus, setPostStatus]);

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

			const load = note.id ?
				wp.apiFetch({ path: collection + '/' + note.id + '?context=edit' }) :
				Promise.resolve({ content: { raw: '' }, modified_gmt: null, status: 'draft', link: null });

			load
				.then(post => {
					if (cancelled) {
						return;
					}
					const parsed = note.id ? parse(post.content.raw) : [wp.blocks.createBlock('core/paragraph')];
					parentRef.current = post.notas_parent || 0;
					setParent(parentRef.current);
					setHasFollowUps(Boolean(post.notas_has_follow_ups));
					lastModified.current = post.modified_gmt;
					postLink.current = post.link;
					setPostStatus(post.status);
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
						if (!note.id) {
							titleEl.textContent = '';
							titleEl.dataset.placeholder = __('Title', 'notas');
							titleEl.focus();
						}
					}
					setStatus(note.id ? 'saved' : 'new');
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
				// Nothing changed: put the note back as it was. (After an edit, Done
				// reloads the saved note, or navigation replaces the reader.)
				// A new note's reader is restored by the App.
				if (!editedThisSession.current && note.id) {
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
				postId: () => postId.current,
				link: () => postLink.current,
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
					additionalData: Object.assign(postId.current ? { post: postId.current } : {}, additionalData),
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
			inspectorHost ? createPortal(
				el(Fragment, null,
					note.base === 'posts' && window.notasFollowUpPicker ?
						el(PanelBody, { title: __('Follow-up to', 'notas'), className: 'notas-inspector__follow-up' },
							el(window.notasFollowUpPicker.FollowUpPicker, {
								postId: postId.current || 0,
								value: parent,
								hasFollowUps,
								onChange: id => {
									parentRef.current = id;
									parentChanged.current = true;
									setParent(id);
									markDirty();
								}
							})
						) : null,
					el(BlockInspector)
				),
				inspectorHost
			) : null,
			el(Popover.Slot)
		);
	}

	/* ---------- Editing bar: status, Settings, Done ---------- */

	const STATUS_TEXT = {
		loading: __('Opening…', 'notas'),
		saved: __('Saved', 'notas'),
		unsaved: __('Edited', 'notas'),
		saving: __('Saving…', 'notas'),
		new: __('New note', 'notas'),
		error: __('Couldn’t save', 'notas'),
		conflict: __('Changed elsewhere', 'notas'),
		'load-error': __('Couldn’t open this note', 'notas')
	};

	function App({ onReady }) {
		const [session, setSession] = useState(null);
		const [status, setStatus] = useState('saved');
		const [postStatus, setPostStatus] = useState('publish');
		const canPublish = Boolean(window.notasEditorLoader && window.notasEditorLoader.canPublish);
		const [inspectorOpen, setInspectorOpen] = useState(false);
		const [inspectorHost, setInspectorHost] = useState(null);
		const controllerRef = useRef(null);
		const sessionRef = useRef(null);
		sessionRef.current = session;

		useEffect(() => {
			root.classList.toggle('notas-is-editing', Boolean(session));
			root.classList.toggle('notas-is-new', Boolean(session && !session.note.id));
			root.classList.toggle('notas-inspector-open', Boolean(session) && inspectorOpen);
		}, [session, inspectorOpen]);

		const start = useCallback(() => {
			const note = currentNote();
			const parts = readerParts();
			if (!note || !parts || !parts.content) {
				return;
			}
			if (sessionRef.current) {
				return;
			}
			prepareBlocks();
			setStatus('loading');
			setSession({ note, parts, key: Date.now() });
		}, []);

		// A blank note in the reading pane, in the same template as the current one
		const startNew = useCallback(() => {
			if (sessionRef.current) {
				return;
			}
			const reader = document.querySelector('.notas-reader');
			if (!reader) {
				return;
			}
			const stash = { html: reader.innerHTML, bodyClass: document.body.className };

			let parts = readerParts();
			if (!parts.title || !parts.content) {
				const main = reader.querySelector('main') || reader;
				main.innerHTML = '<h1 class="wp-block-post-title"></h1><div class="entry-content wp-block-post-content is-layout-flow"></div>';
				parts = readerParts();
			}

			// Phones slide to the note; nothing in the list is current yet
			document.body.className = document.body.className.replace(/(?:^|\s)current-post-\d+/g, '');
			document.body.classList.remove('home');
			document.body.classList.add('single');
			document.querySelectorAll('.note-list-item.is-current-post').forEach(item => item.classList.remove('is-current-post'));
			reader.scrollTop = 0;

			prepareBlocks();
			setStatus('loading');
			setPostStatus('draft');
			setSession({ note: { id: null, base: 'posts' }, parts, stash, key: Date.now() });
		}, []);

		const close = useCallback(() => {
			sessionRef.current = null;
			setSession(null);
			setInspectorOpen(false);
		}, []);

		// Save, close the editor, and optionally show the saved note
		const finish = useCallback(async ({ reload = true, discard = false, publish = false } = {}) => {
			const current = sessionRef.current;
			if (!current) {
				return;
			}
			const controller = controllerRef.current;
			if (controller && !discard) {
				await controller.save({ final: true, publish });
			}
			const edited = controller && controller.edited();
			const postId = controller && controller.postId();
			const link = controller && controller.link();
			close();

			// A new note that never got saved: put the reading pane back
			if (!current.note.id && !postId) {
				const reader = document.querySelector('.notas-reader');
				if (reader) {
					reader.innerHTML = current.stash.html;
				}
				document.body.className = current.stash.bodyClass;
				return;
			}

			if (reload && (edited || discard || publish) && window.notasNavigation) {
				// New or just-published notes move to their own address
				const target = (!current.note.id || publish) && link ? link : window.location.href;
				await window.notasNavigation.load(target, { push: target !== window.location.href });
			}
			// The title, date group, preview or draft label may have changed
			if ((edited || publish) && window.notasNoteList) {
				window.notasNoteList.refresh();
			}
		}, [close]);

		const overwrite = useCallback(async () => {
			const controller = controllerRef.current;
			if (controller) {
				await controller.save({ force: true }).catch(() => {});
			}
		}, []);

		// The loader starts editing once this is ready
		useEffect(() => {
			onReady({ start, startNew });
		}, [onReady, start, startNew]);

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
			return null;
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
			const finishButtons = postStatus === 'publish' ?
				[el(Button, { key: 'done', variant: 'primary', className: 'notas-edit-bar__done', onClick: () => finish().catch(() => {}) }, __('Done', 'notas'))] :
				[
					el(Button, { key: 'draft', variant: canPublish ? 'tertiary' : 'primary', onClick: () => finish().catch(() => {}) }, __('Save draft', 'notas')),
					canPublish ? el(Button, { key: 'publish', variant: 'primary', className: 'notas-edit-bar__done', onClick: () => finish({ publish: true }).catch(() => {}) }, __('Publish', 'notas')) : null
				];
			actions = [
				status === 'error' ? el(Button, { key: 'retry', variant: 'tertiary', onClick: () => controllerRef.current && controllerRef.current.save().catch(() => {}) }, __('Retry', 'notas')) : null,
				el(Button, {
					key: 'settings',
					className: 'notas-edit-bar__button',
					icon: settingsIcon,
					label: inspectorOpen ? __('Hide settings', 'notas') : __('Show settings', 'notas'),
					isPressed: inspectorOpen,
					onClick: () => setInspectorOpen(open => !open),
					showTooltip: true
				})
			].concat(finishButtons);
		}

		return el(Fragment, null,
			el('div', { className: 'notas-edit-bar is-editing' },
				el('span', { className: 'notas-edit-bar__status is-' + status, role: 'status' }, STATUS_TEXT[status] || ''),
				actions
			),
			el('div', {
				className: 'notas-inspector' + (inspectorOpen ? ' is-open' : ''),
				ref: setInspectorHost,
				'aria-label': __('Settings', 'notas'),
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
					setPostStatus,
					controllerRef
				})
			)
		);
	}

	// Mount once; the loader waits on this promise, then calls start()
	window.notasFrontEditorReady = new Promise(resolve => {
		const container = document.createElement('div');
		container.className = 'notas-front-editor';
		document.body.appendChild(container);
		createRoot(container).render(el(App, { onReady: resolve }));
	});
})();
