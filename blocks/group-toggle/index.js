/**
 * Notas Theme - Group Follow-ups Toggle block (editor)
 *
 * The block has no settings; the editor shows the button as visitors see it.
 * Plain script, no build step: uses the wp.* globals.
 *
 * @package Notas
 */

( function ( blocks, blockEditor, element, i18n ) {
	'use strict';

	const el = element.createElement;
	const { __ } = i18n;
	const { useBlockProps } = blockEditor;

	blocks.registerBlockType( 'notas/group-toggle', {
		edit: function () {
			return el(
				'div',
				useBlockProps(),
				el(
					'span',
					{ className: 'wp-block-notas-group-toggle__button', title: __( 'Group follow-ups', 'notas' ) },
					el(
						'svg',
						{ viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
						el( 'path', { d: 'M4.5 6h15M11 12h8.5M11 18h8.5M6.5 8.5V16a2 2 0 0 0 2 2M6.5 12h2' } )
					)
				)
			);
		},
		save: function () {
			return null;
		},
	} );
} )( window.wp.blocks, window.wp.blockEditor, window.wp.element, window.wp.i18n );
