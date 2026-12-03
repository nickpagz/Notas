/**
 * Notas Theme - Dark Mode Toggle block (editor)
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

	blocks.registerBlockType( 'notas/color-scheme-toggle', {
		edit: function () {
			return el(
				'div',
				useBlockProps(),
				el(
					'span',
					{ className: 'wp-block-notas-color-scheme-toggle__button', title: __( 'Dark mode', 'notas' ) },
					el(
						'svg',
						{ className: 'wp-block-notas-color-scheme-toggle__moon', viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
						el( 'path', { d: 'M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z' } )
					)
				)
			);
		},
		save: function () {
			return null;
		},
	} );
} )( window.wp.blocks, window.wp.blockEditor, window.wp.element, window.wp.i18n );
