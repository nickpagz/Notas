<?php
/**
 * Dark Mode Toggle block.
 *
 * The colour scheme is set before the page is drawn by the head script in
 * inc/color-scheme.php; view.js switches it and remembers the choice.
 *
 * @package Notas
 */

$notas_toggle_label = __( 'Dark mode', 'notas' );
?>
<div <?php echo get_block_wrapper_attributes(); ?>>
	<button type="button" class="wp-block-notas-color-scheme-toggle__button" aria-pressed="false" aria-label="<?php echo esc_attr( $notas_toggle_label ); ?>" title="<?php echo esc_attr( $notas_toggle_label ); ?>">
		<svg class="wp-block-notas-color-scheme-toggle__moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/></svg>
		<svg class="wp-block-notas-color-scheme-toggle__sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3.6"/><path d="M12 3.5v1.6M12 18.9v1.6M3.5 12h1.6M18.9 12h1.6M6 6l1.1 1.1M16.9 16.9L18 18M6 18l1.1-1.1M16.9 7.1L18 6"/></svg>
	</button>
</div>
