<?php
/**
 * Sample notes for the WordPress Playground demo (see playground/blueprint.json).
 *
 * Fills a fresh site with notes spread across the list's date bands, a
 * couple of pages for the menu, and the site settings the demo needs.
 * Dates are relative to now, so the bands are right whenever the demo is
 * opened. Not part of the theme zip.
 *
 * @package Notas
 */

if ( ! defined( 'ABSPATH' ) || get_option( 'notas_playground_content' ) ) {
	return;
}

global $wpdb;

update_option( 'blogname', 'Notas' );
update_option( 'blogdescription', 'A notebook on the web' );
update_option( 'permalink_structure', '/%year%/%monthnum%/%day%/%postname%/' );
flush_rewrite_rules();

// WordPress's own sample post and page
wp_delete_post( 1, true );
wp_delete_post( 2, true );

if ( ! function_exists( 'notas_playground_checklist' ) ) :
	// Checklist block markup; an item starting with "x " is ticked
	function notas_playground_checklist( $items ) {
		$markup = '';
		foreach ( $items as $item ) {
			$checked = 0 === strpos( $item, 'x ' );
			$text    = $checked ? substr( $item, 2 ) : $item;
			$attrs   = array( 'uid' => strtolower( wp_generate_password( 10, false ) ) );
			if ( $checked ) {
				$attrs['checked'] = true;
			}
			$markup .= sprintf(
				"<!-- wp:notas/checklist-item %s -->\n<li class=\"wp-block-notas-checklist-item%s\"><span class=\"wp-block-notas-checklist-item__text\">%s</span></li>\n<!-- /wp:notas/checklist-item -->\n\n",
				wp_json_encode( $attrs ),
				$checked ? ' is-checked' : '',
				$text
			);
		}
		return "<!-- wp:notas/checklist -->\n<ul class=\"wp-block-notas-checklist\">" . rtrim( $markup ) . "</ul>\n<!-- /wp:notas/checklist -->\n\n";
	}
endif;

if ( ! function_exists( 'notas_playground_blocks' ) ) :
	// Paragraphs, headings and lists written as simple tagged lines
	function notas_playground_blocks( $lines ) {
		$markup = '';
		foreach ( $lines as $line ) {
			if ( is_array( $line ) ) {
				$items = '';
				foreach ( $line as $item ) {
					$items .= "<!-- wp:list-item -->\n<li>{$item}</li>\n<!-- /wp:list-item -->\n\n";
				}
				$markup .= "<!-- wp:list -->\n<ul class=\"wp-block-list\">" . rtrim( $items ) . "</ul>\n<!-- /wp:list -->\n\n";
			} elseif ( 0 === strpos( $line, '## ' ) ) {
				$markup .= "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">" . substr( $line, 3 ) . "</h2>\n<!-- /wp:heading -->\n\n";
			} elseif ( 0 === strpos( $line, '> ' ) ) {
				$markup .= "<!-- wp:quote -->\n<blockquote class=\"wp-block-quote\"><!-- wp:paragraph -->\n<p>" . substr( $line, 2 ) . "</p>\n<!-- /wp:paragraph --></blockquote>\n<!-- /wp:quote -->\n\n";
			} elseif ( 0 === strpos( $line, '[] ' ) ) {
				$markup .= notas_playground_checklist( explode( ' | ', substr( $line, 3 ) ) );
			} else {
				$markup .= "<!-- wp:paragraph -->\n<p>{$line}</p>\n<!-- /wp:paragraph -->\n\n";
			}
		}
		return rtrim( $markup );
	}
endif;

// Title, how long ago it was last edited (in minutes), content, and the note it follows up on
$minute = 60;
$day    = DAY_IN_SECONDS / $minute;
$notes  = array(
	array(
		'Welcome to Notas',
		5,
		array(
			'Notas is a WordPress theme that turns a blog into a notebook: your notes in a list on the left, the one you’re reading on the right. The list is ordered by when each note was last edited, so whatever you’re working on stays at the top.',
			'## Things to try',
			'[] Open another note from the list. The page doesn’t reload. | Search your notes with the magnifier at the top. | Switch to dark mode with the moon. | x Tick a box like this one. Ticks are saved. | Press the pencil at the top right to edit this note, or the button beside the site title to start a new one. | Hover over a note in the list and move it to the Trash, then press Undo. | Leave a comment under a note. | Group follow-ups with the button beside the moon, then open a group with its triangle.',
			'You’re logged in as an administrator in this demo. Everything you do stays in your browser and disappears when you close the tab.',
		),
	),
	array(
		'Groceries',
		3 * 60,
		array(
			'[] x Oat milk | x Lemons | Sourdough flour | Tinned tomatoes | Basil | Parmesan | Coffee beans',
		),
	),
	array(
		'Sourdough, attempt five',
		$day + 2 * 60,
		array(
			'Less water (72%) and a deeper score. The ear finally opened up properly.',
			'Next: try a little rye in the starter.',
		),
		'Sourdough, attempt four',
	),
	array(
		'Garden: first tomatoes',
		4 * $day,
		array(
			'The first three tomatoes are in. The basil next to them is doing even better.',
		),
		'Garden plan',
	),
	array(
		'Slow mornings',
		$day + 4 * 60,
		array(
			'I’ve started leaving my phone in the kitchen overnight. The first half hour of the day now goes to coffee, the window and whatever book is on the table.',
			'It isn’t a productivity trick. The day still fills up. But it starts with something I chose rather than something that was sent to me.',
		),
	),
	array(
		'Weekend in Lisbon',
		3 * $day,
		array(
			'A rough plan for the long weekend.',
			'## Saturday',
			array( 'Walk up through Alfama in the morning', 'Lunch near the river', 'Tram 28 if the queue is short, otherwise walk' ),
			'## Sunday',
			array( 'Market at LX Factory', 'Sunset from a miradouro' ),
			'[] x Book flights | Book a room | Check the museum opening hours',
		),
	),
	array(
		'Site relaunch: meeting notes',
		5 * $day,
		array(
			'Agreed to launch with the new navigation and leave the archive redesign for a second pass.',
			'## Actions',
			'[] x Send the final copy to Sam | Test the contact form on mobile | Set up redirects for the old URLs | Pick a launch date',
		),
	),
	array(
		'Sourdough, attempt four',
		12 * $day,
		array(
			'Better. A longer cold proof (about 14 hours) gave a much more open crumb, and the crust finally cracked properly.',
			'> Next time: a little less water, and score deeper.',
			array( '500g flour, 375g water, 100g starter, 10g salt', 'Four sets of stretch and folds', 'Bake at 250°C, lid on for 20 minutes, lid off for 25' ),
		),
	),
	array(
		'Books to read',
		18 * $day,
		array(
			'[] x A novel someone recommended at dinner | The history book on the shelf since spring | Something short to read on the train | A book of poems, slowly',
		),
	),
	array(
		'Shortcuts I keep forgetting',
		26 * $day,
		array(
			array( '<code>Cmd + Shift + 4</code> then Space: screenshot a window', '<code>Option + Delete</code>: delete a word', '<code>Cmd + `</code>: switch between windows of the same app' ),
		),
	),
	array(
		'Garden plan',
		45 * $day,
		array(
			'The bed by the fence gets sun all afternoon. Tomatoes and basil go there; lettuce goes in the shadier corner by the shed.',
			'[] x Turn the compost | Order seeds | Fix the gate latch',
		),
	),
	array(
		'Packing list',
		70 * $day,
		array(
			'[] x Passport | x Chargers | x Headphones | Rain jacket | Something to read',
		),
	),
	array(
		'A year of notes',
		200 * $day,
		array(
			'Looking back over a year of notes, the useful ones were rarely the long ones. A line written in the moment beat a tidy summary written later.',
		),
	),
	array(
		'First note',
		400 * $day,
		array(
			'Testing, testing. If you can read this, the notebook works.',
		),
	),
);

// Today's notes stay today, even just after midnight
$now      = time();
$midnight = ( new DateTimeImmutable( 'today', wp_timezone() ) )->getTimestamp();

$note_ids = array();
foreach ( $notes as $note ) {
	list( $title, $minutes_ago, $lines ) = $note;

	$timestamp = $now - $minutes_ago * $minute;
	if ( $minutes_ago < $day && $timestamp < $midnight ) {
		$timestamp = min( $now, $midnight + $minute );
	}
	$date_gmt = gmdate( 'Y-m-d H:i:s', $timestamp );

	// A new post's last-edited date is its publish date
	$note_ids[ $title ] = wp_insert_post(
		array(
			'post_title'    => $title,
			'post_content'  => notas_playground_blocks( $lines ),
			'post_status'   => 'publish',
			'post_date'     => get_date_from_gmt( $date_gmt ),
			'post_date_gmt' => $date_gmt,
		)
	);
}

// Follow-ups, once their notes exist. Straight to the table, so the notes keep their dates.
foreach ( $notes as $note ) {
	if ( ! empty( $note[3] ) ) {
		$wpdb->update( $wpdb->posts, array( 'post_parent' => $note_ids[ $note[3] ] ), array( 'ID' => $note_ids[ $note[0] ] ) );
		clean_post_cache( $note_ids[ $note[0] ] );
	}
}

// A few comments; true at the end makes it the author's reply to the one before.
// Adding comments leaves the notes' last-edited dates alone.
$comments = array(
	array( 'Sourdough, attempt four', 'Maya', 'That crumb sounds great. Do you shape it straight out of the fridge, or let it warm up first?', 11 * $day ),
	array( 'Sourdough, attempt four', 'Notas', 'Straight out of the fridge. It’s much easier to score when it’s cold.', 11 * $day - 90, true ),
	array( 'Sourdough, attempt four', 'Tom', 'Saving this. My attempt three looked a lot like your attempt three.', 9 * $day ),
	array( 'Weekend in Lisbon', 'Inês', 'Go early for tram 28, before nine if you can. And don’t skip the custard tarts.', 2 * $day ),
);
$last_comment = 0;
foreach ( $comments as $comment ) {
	$date_gmt     = gmdate( 'Y-m-d H:i:s', $now - $comment[3] * $minute );
	$is_reply     = ! empty( $comment[4] );
	$last_comment = wp_insert_comment(
		array(
			'comment_post_ID'  => $note_ids[ $comment[0] ],
			'comment_author'   => $comment[1],
			'comment_content'  => $comment[2],
			'comment_parent'   => $is_reply ? $last_comment : 0,
			'user_id'          => $is_reply ? 1 : 0,
			'comment_approved' => 1,
			'comment_date'     => get_date_from_gmt( $date_gmt ),
			'comment_date_gmt' => $date_gmt,
		)
	);
}

// Pages for the menu
$pages = array(
	'About' => 'This is a demo of the Notas theme. Pages like this one appear in the menu at the top of the list.',
	'Now'   => 'What I’m working on, reading and thinking about at the moment.',
);
foreach ( $pages as $title => $text ) {
	wp_insert_post(
		array(
			'post_title'   => $title,
			'post_content' => notas_playground_blocks( array( $text ) ),
			'post_status'  => 'publish',
			'post_type'    => 'page',
		)
	);
}

update_option( 'notas_playground_content', 1 );
