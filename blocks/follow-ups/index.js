/**
 * Notas Theme - Follow-ups block (editor)
 *
 * What it shows depends on the note, so the editor shows an example of
 * the "Follow-up to" line. Plain script, no build step: uses the wp.* globals.
 *
 * @package Notas
 */

( function ( blocks, blockEditor, element, i18n ) {
	'use strict';

	const el = element.createElement;
	const { __ } = i18n;
	const { useBlockProps } = blockEditor;

	blocks.registerBlockType( 'notas/follow-ups', {
		edit: function () {
			return el(
				'p',
				useBlockProps( { className: 'is-follow-up' } ),
				el(
					'svg',
					{ className: 'wp-block-notas-follow-ups__icon', viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
					el( 'path', { d: 'M9.5 8.5 5 13l4.5 4.5M5 13h9.5a4.5 4.5 0 0 0 4.5-4.5V5' } )
				),
				el(
					'span',
					null,
					__( 'Follow-up to', 'notas' ) + ' ',
					el( 'span', { className: 'wp-block-notas-follow-ups__link' }, __( 'Another note', 'notas' ) )
				)
			);
		},
		save: function () {
			return null;
		},
	} );
} )( window.wp.blocks, window.wp.blockEditor, window.wp.element, window.wp.i18n );
