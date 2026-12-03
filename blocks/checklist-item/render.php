<?php
/**
 * Checklist item: adds the checkbox to the saved <li>.
 *
 * The saved markup is just the item's text, so it still reads fine if the
 * theme is switched off. People who can edit the note get a working
 * checkbox; everyone else sees a disabled one.
 *
 * @package Notas
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Saved block markup.
 * @var WP_Block $block      Block instance.
 */

$notas_post_id = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : get_the_ID();
$notas_uid     = isset( $attributes['uid'] ) ? (string) $attributes['uid'] : '';
$notas_checked = ! empty( $attributes['checked'] );
$notas_can     = $notas_post_id && '' !== $notas_uid && current_user_can( 'edit_post', $notas_post_id );
$notas_text_id = wp_unique_id( 'notas-check-text-' );

$notas_processor = new WP_HTML_Tag_Processor( $content );

if ( $notas_processor->next_tag( 'li' ) ) {
	if ( $notas_checked ) {
		$notas_processor->add_class( 'is-checked' );
	} else {
		$notas_processor->remove_class( 'is-checked' );
	}
}

if ( $notas_processor->next_tag( array( 'class_name' => 'wp-block-notas-checklist-item__text' ) ) ) {
	$notas_processor->set_attribute( 'id', $notas_text_id );
}

$notas_html = $notas_processor->get_updated_html();

$notas_check = sprintf(
	'<label class="wp-block-notas-checklist-item__check"><input type="checkbox" class="wp-block-notas-checklist-item__box" aria-labelledby="%1$s"%2$s%3$s><span class="wp-block-notas-checklist-item__mark" aria-hidden="true"></span></label>',
	esc_attr( $notas_text_id ),
	$notas_checked ? ' checked' : '',
	$notas_can
		? sprintf( ' data-post-id="%d" data-uid="%s"', $notas_post_id, esc_attr( $notas_uid ) )
		: ' disabled'
);

// Put the checkbox straight after the opening <li …>.
echo preg_replace( '/^(\s*<li\b[^>]*>)/', '$1' . $notas_check, $notas_html, 1 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
