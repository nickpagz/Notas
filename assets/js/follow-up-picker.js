/**
 * Notas Theme - "Follow-up to" picker
 *
 * Choose the note this one follows up on (see inc/follow-ups.php). Used in
 * wp-admin's editor (follow-up-panel.js) and in the front-end editor's
 * settings (front-editor.js). Plain script, no build step.
 *
 * @package Notas
 */

(function(wp) {
	'use strict';

	const { createElement: el, useState, useEffect, Fragment } = wp.element;
	const { SearchControl, Button, Spinner } = wp.components;
	const { decodeEntities } = wp.htmlEntities;
	const { __, sprintf } = wp.i18n;

	function noteTitle(post) {
		const title = post && post.title ? decodeEntities(post.title.rendered || '') : '';
		return title || __('Untitled note', 'notas');
	}

	/**
	 * @param {Object}   props
	 * @param {number}   props.postId       The note being edited (0 when it isn't saved yet).
	 * @param {number}   props.value        The note it follows up on; 0 for none.
	 * @param {boolean}  props.hasFollowUps Whether other notes follow up on this one.
	 * @param {Function} props.onChange     Called with the chosen note's ID, or 0.
	 */
	function FollowUpPicker({ postId, value, hasFollowUps, onChange }) {
		const [parent, setParent] = useState(null);
		const [query, setQuery] = useState('');
		const [results, setResults] = useState([]);
		const [searching, setSearching] = useState(false);

		// The chosen note's title
		useEffect(() => {
			if (!value) {
				setParent(null);
				return;
			}
			let cancelled = false;
			wp.apiFetch({ path: '/wp/v2/posts/' + value + '?context=edit&_fields=id,title,status' })
				.then(post => {
					if (!cancelled) {
						setParent(post);
					}
				})
				.catch(() => {
					if (!cancelled) {
						setParent({ id: value, title: { rendered: __('A note that no longer exists', 'notas') } });
					}
				});
			return () => {
				cancelled = true;
			};
		}, [value]);

		useEffect(() => {
			if (query.trim().length < 2) {
				setResults([]);
				return;
			}
			let cancelled = false;
			const timer = setTimeout(() => {
				setSearching(true);
				const exclude = postId ? '&exclude=' + postId : '';
				wp.apiFetch({ path: '/wp/v2/posts?search=' + encodeURIComponent(query.trim()) + '&per_page=6' + exclude + '&_fields=id,title,notas_parent' })
					.then(posts => {
						// Choosing a follow-up links to its parent, so name the parent
						const parentIds = posts.map(post => post.notas_parent).filter(Boolean);
						if (!parentIds.length) {
							return posts;
						}
						return wp.apiFetch({ path: '/wp/v2/posts?include=' + parentIds.join(',') + '&per_page=' + parentIds.length + '&_fields=id,title' })
							.then(parents => posts.map(post => {
								const parentPost = parents.find(item => item.id === post.notas_parent);
								return parentPost ? Object.assign({}, post, { parentTitle: noteTitle(parentPost) }) : post;
							}))
							.catch(() => posts);
					})
					.then(posts => {
						if (!cancelled) {
							setResults(posts);
						}
					})
					.catch(() => {
						if (!cancelled) {
							setResults([]);
						}
					})
					.finally(() => {
						if (!cancelled) {
							setSearching(false);
						}
					});
			}, 250);
			return () => {
				cancelled = true;
				clearTimeout(timer);
			};
		}, [query, postId]);

		function choose(id) {
			onChange(id);
			setQuery('');
			setResults([]);
		}

		if (hasFollowUps) {
			return el('p', { className: 'notas-follow-up-picker__help' },
				__('Other notes follow up on this one, so it can’t be a follow-up itself.', 'notas')
			);
		}

		return el('div', { className: 'notas-follow-up-picker' },
			value ?
				el('div', { className: 'notas-follow-up-picker__current' },
					el('span', null, parent ? noteTitle(parent) : el(Spinner)),
					el(Button, { variant: 'link', isDestructive: true, onClick: () => choose(0) }, __('Remove', 'notas'))
				) :
				el('p', { className: 'notas-follow-up-picker__help' }, __('Choose the note this one follows up on.', 'notas')),
			el(SearchControl, {
				__nextHasNoMarginBottom: true,
				label: value ? __('Choose a different note', 'notas') : __('Search notes', 'notas'),
				placeholder: value ? __('Choose a different note', 'notas') : __('Search notes', 'notas'),
				value: query,
				onChange: setQuery
			}),
			searching ? el(Spinner) : null,
			results.length ?
				el('ul', { className: 'notas-follow-up-picker__results', role: 'list' },
					results.map(post => el('li', { key: post.id },
						el(Button, { variant: 'tertiary', onClick: () => choose(post.id) },
							el(Fragment, null,
								noteTitle(post),
								post.parentTitle ?
									/* translators: %s: title of the note a follow-up belongs to */
									el('span', { className: 'notas-follow-up-picker__note' }, sprintf(__('A follow-up to %s, so you’ll link to that', 'notas'), post.parentTitle)) :
									null
							)
						)
					))
				) :
				(query.trim().length >= 2 && !searching ? el('p', { className: 'notas-follow-up-picker__help' }, __('No notes found.', 'notas')) : null)
		);
	}

	window.notasFollowUpPicker = { FollowUpPicker };
})(window.wp);
