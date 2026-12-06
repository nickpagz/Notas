/**
 * Notas Theme - "Follow-up to" in wp-admin's editor
 *
 * A panel in the post's settings with the picker from follow-up-picker.js,
 * saved with the post as notas_parent (see inc/follow-ups.php).
 * Plain script, no build step.
 *
 * @package Notas
 */

(function(wp) {
	'use strict';

	const { createElement: el } = wp.element;
	const { useSelect, useDispatch } = wp.data;
	const { __ } = wp.i18n;
	const PluginDocumentSettingPanel = (wp.editor && wp.editor.PluginDocumentSettingPanel) || (wp.editPost && wp.editPost.PluginDocumentSettingPanel);
	const { FollowUpPicker } = window.notasFollowUpPicker;

	function FollowUpPanel() {
		const { postId, value, hasFollowUps } = useSelect(select => {
			const editor = select('core/editor');
			return {
				postId: editor.getCurrentPostId(),
				value: editor.getEditedPostAttribute('notas_parent') || 0,
				hasFollowUps: Boolean(editor.getCurrentPostAttribute('notas_has_follow_ups'))
			};
		}, []);
		const { editPost } = useDispatch('core/editor');

		return el(PluginDocumentSettingPanel, { name: 'notas-follow-up', title: __('Follow-up to', 'notas') },
			el(FollowUpPicker, {
				postId,
				value,
				hasFollowUps,
				onChange: id => editPost({ notas_parent: id })
			})
		);
	}

	wp.plugins.registerPlugin('notas-follow-up', { render: FollowUpPanel });
})(window.wp);
